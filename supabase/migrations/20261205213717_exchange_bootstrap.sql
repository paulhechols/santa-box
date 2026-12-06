create schema santa_box;
revoke all on schema santa_box from public, anon, authenticated;
grant usage on schema santa_box to service_role;

create table santa_box.exchanges (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  invite uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  drawn_at timestamptz
);
create index exchanges_owner_idx on santa_box.exchanges (owner_id, created_at desc);

create table santa_box.participants (
  id uuid primary key default gen_random_uuid(),
  exchange_id uuid not null references santa_box.exchanges on delete cascade,
  private_token uuid not null unique default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  wishlist text not null check (char_length(wishlist) <= 2000),
  sms_phone text check (sms_phone ~ '^\+[1-9][0-9]{7,14}$'),
  sms_opted_in_at timestamptz,
  check ((sms_phone is null) = (sms_opted_in_at is null)),
  unique (exchange_id, id),
  unique (exchange_id, sms_phone)
);

create table santa_box.assignments (
  exchange_id uuid not null,
  giver_id uuid primary key,
  recipient_id uuid not null unique,
  check (giver_id <> recipient_id),
  foreign key (exchange_id, giver_id) references santa_box.participants (exchange_id, id) on delete cascade,
  foreign key (exchange_id, recipient_id) references santa_box.participants (exchange_id, id) on delete cascade
);

create table santa_box.deliveries (
  giver_id uuid primary key references santa_box.assignments on delete cascade,
  state text not null default 'queued' check (state in ('queued', 'sending', 'accepted', 'delivered', 'failed', 'unknown', 'test')),
  provider text check (provider in ('test', 'dialpad', 'telnyx')),
  provider_id text,
  attempted_at timestamptz,
  poll_after timestamptz,
  unique (provider, provider_id)
);
create index deliveries_queue_idx on santa_box.deliveries (giver_id) where state = 'queued';
create index deliveries_poll_idx on santa_box.deliveries (poll_after) where state = 'accepted' and provider = 'telnyx';

create table santa_box.dialpad_receipts (
  provider_id text primary key,
  state text not null check (state in ('delivered', 'failed')),
  occurred_at bigint not null
);

alter table santa_box.exchanges enable row level security;
alter table santa_box.participants enable row level security;
alter table santa_box.assignments enable row level security;
alter table santa_box.deliveries enable row level security;
alter table santa_box.dialpad_receipts enable row level security;
grant select, insert, update on all tables in schema santa_box to service_role;

create function public.santa_create(owner uuid, exchange_name text) returns void
language sql security invoker set search_path = '' as $$
  insert into santa_box.exchanges (owner_id, name) values (owner, exchange_name);
$$;

create function public.santa_dashboard(owner uuid)
returns table (id uuid, name text, invite uuid, drawn_at timestamptz, participants bigint, delivery jsonb)
language sql stable security invoker set search_path = '' as $$
  select e.id, e.name, e.invite, e.drawn_at,
    (select count(*) from santa_box.participants p where p.exchange_id = e.id),
    coalesce((
      select jsonb_object_agg(state, total) from (
        select case
          when d.state = 'sending' and d.attempted_at < now() - interval '2 minutes' then 'unknown'
          else coalesce(r.state, d.state)
        end as state, count(*) as total
        from santa_box.assignments a
        join santa_box.deliveries d on d.giver_id = a.giver_id
        left join santa_box.dialpad_receipts r on d.provider = 'dialpad' and r.provider_id = d.provider_id
        where a.exchange_id = e.id
        group by 1
      ) counts
    ), '{}'::jsonb)
  from santa_box.exchanges e where e.owner_id = owner order by e.created_at desc;
$$;

create function public.santa_invite(invite_token uuid)
returns table (name text, is_open boolean)
language sql stable security invoker set search_path = '' as $$
  select e.name, e.drawn_at is null from santa_box.exchanges e where e.invite = invite_token;
$$;

create function public.santa_join(invite_token uuid, guest_name text, guest_wishlist text, phone text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  exchange uuid;
  guest_token uuid;
begin
  select id into exchange from santa_box.exchanges where invite = invite_token and drawn_at is null for update;
  if not found then return null; end if;
  insert into santa_box.participants (exchange_id, name, wishlist, sms_phone, sms_opted_in_at)
  values (exchange, guest_name, guest_wishlist, phone, case when phone is not null then now() end)
  returning private_token into guest_token;
  return guest_token;
end;
$$;

create function public.santa_wishlist(guest_token uuid)
returns table (exchange_name text, recipient_name text, wishlist text)
language sql stable security invoker set search_path = '' as $$
  select e.name, recipient.name, recipient.wishlist
  from santa_box.participants guest
  join santa_box.exchanges e on e.id = guest.exchange_id
  left join santa_box.assignments a on a.giver_id = guest.id
  left join santa_box.participants recipient on recipient.id = a.recipient_id
  where guest.private_token = guest_token;
$$;

-- Serialize joining and drawing on the exchange row. A shuffled cycle gives everyone
-- one distinct recipient, and assignments and queued SMS commit in one transaction.
create function public.santa_draw(owner uuid, exchange uuid)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  already_drawn timestamptz;
  guests uuid[];
begin
  select drawn_at into already_drawn from santa_box.exchanges where id = exchange and owner_id = owner for update;
  if not found then return 'missing'; end if;
  if already_drawn is not null then return 'drawn'; end if;
  select array_agg(id order by random()) into guests from santa_box.participants where exchange_id = exchange;
  if coalesce(cardinality(guests), 0) < 2 then return 'too_few'; end if;
  insert into santa_box.assignments (exchange_id, giver_id, recipient_id)
    select exchange, guests[i], guests[i % cardinality(guests) + 1]
    from generate_subscripts(guests, 1) as positions(i);
  insert into santa_box.deliveries (giver_id)
    select id from santa_box.participants where exchange_id = exchange and sms_opted_in_at is not null;
  update santa_box.exchanges set drawn_at = now() where id = exchange;
  return 'ok';
end;
$$;

-- Claim one row at a time. An uncertain provider outcome is never retried blindly.
create function public.santa_claim(sender text, exchange uuid, only_phone text, test_only boolean)
returns table (giver_id uuid, phone text, private_token uuid)
language sql security invoker set search_path = '' as $$
  with candidate as (
    select d.giver_id, p.sms_phone, p.private_token
    from santa_box.deliveries d
    join santa_box.participants p on p.id = d.giver_id
    where d.state = 'queued' and (exchange is null or p.exchange_id = exchange)
      and (only_phone is null or p.sms_phone = only_phone)
      and (not test_only or p.sms_phone like '+120255501%')
    order by d.giver_id limit 1 for update of d skip locked
  )
  update santa_box.deliveries d set state = 'sending', provider = sender, attempted_at = now()
  from candidate c where d.giver_id = c.giver_id
  returning d.giver_id, c.sms_phone, c.private_token;
$$;

create function public.santa_finish(giver uuid, result text, message_id text)
returns void language sql security invoker set search_path = '' as $$
  update santa_box.deliveries set state = result, provider_id = message_id, poll_after = now() + interval '1 minute'
  where giver_id = giver and state = 'sending';
$$;

create function public.santa_dialpad_receipt(message_id text, result text, event_time bigint)
returns void language sql security invoker set search_path = '' as $$
  insert into santa_box.dialpad_receipts (provider_id, state, occurred_at) values (message_id, result, event_time)
  on conflict (provider_id) do update set state = excluded.state, occurred_at = excluded.occurred_at
    where excluded.occurred_at > santa_box.dialpad_receipts.occurred_at;
$$;

create function public.santa_poll_telnyx() returns table (provider_id text)
language sql security invoker set search_path = '' as $$
  with candidate as (
    select giver_id from santa_box.deliveries
    where provider = 'telnyx' and state = 'accepted' and poll_after <= now()
    order by poll_after limit 10 for update skip locked
  )
  update santa_box.deliveries d set poll_after = now() + interval '5 minutes'
  from candidate c where d.giver_id = c.giver_id returning d.provider_id;
$$;

create function public.santa_telnyx_status(message_id text, result text)
returns void language sql security invoker set search_path = '' as $$
  update santa_box.deliveries set state = result
  where provider = 'telnyx' and provider_id = message_id and state = 'accepted';
$$;

-- Supabase exposes public RPCs by name. Only the backend can execute these functions.
do $$
declare operation regprocedure;
begin
  for operation in select p.oid::regprocedure from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and starts_with(p.proname, 'santa_')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', operation);
    execute format('grant execute on function %s to service_role', operation);
  end loop;
end;
$$;
