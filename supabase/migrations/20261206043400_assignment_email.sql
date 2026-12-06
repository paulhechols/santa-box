-- Preserve older assignments and SMS history while switching new draws to email.
alter table santa_box.participants add column assignment_email text
  check (char_length(assignment_email) between 3 and 254);
create unique index participants_assignment_email_idx
  on santa_box.participants (exchange_id, assignment_email)
  where assignment_email is not null;

alter table santa_box.deliveries
  add column channel text not null default 'sms' check (channel in ('email', 'sms')),
  drop constraint deliveries_provider_check,
  add constraint deliveries_provider_check check (provider in ('test', 'dialpad', 'telnyx', 'resend'));

-- Prevent an older deployment from claiming legacy SMS or new email deliveries.
revoke execute on function public.santa_claim(text, uuid, text, boolean) from service_role;

create function public.santa_join_email(invite_token uuid, guest_name text, guest_wishlist text, email text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  exchange uuid;
  guest_token uuid;
begin
  select id into exchange from santa_box.exchanges where invite = invite_token and drawn_at is null for update;
  if not found then return null; end if;
  insert into santa_box.participants (exchange_id, name, wishlist, assignment_email)
  values (exchange, guest_name, guest_wishlist, lower(btrim(email)))
  returning private_token into guest_token;
  return guest_token;
end;
$$;

create or replace function public.santa_draw(owner uuid, exchange uuid)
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
  insert into santa_box.deliveries (giver_id, channel)
    select id, 'email' from santa_box.participants where exchange_id = exchange and assignment_email is not null;
  update santa_box.exchanges set drawn_at = now() where id = exchange;
  return 'ok';
end;
$$;

create or replace function public.santa_dashboard(owner uuid)
returns table (id uuid, name text, invite uuid, drawn_at timestamptz, participants bigint, delivery jsonb)
language sql stable security invoker set search_path = '' as $$
  select e.id, e.name, e.invite, e.drawn_at,
    (select count(*) from santa_box.participants p where p.exchange_id = e.id),
    coalesce((
      select jsonb_object_agg(state, total) from (
        select case
          when d.state = 'sending' and d.attempted_at < now() - interval '2 minutes' then 'unknown'
          else d.state
        end as state, count(*) as total
        from santa_box.assignments a
        join santa_box.deliveries d on d.giver_id = a.giver_id
        where a.exchange_id = e.id and d.channel = 'email'
        group by 1
      ) counts
    ), '{}'::jsonb)
  from santa_box.exchanges e where e.owner_id = owner order by e.created_at desc;
$$;

create function public.santa_claim_email(exchange uuid, only_email text)
returns table (giver_id uuid, email text, private_token uuid)
language sql security invoker set search_path = '' as $$
  with candidate as (
    select d.giver_id, p.assignment_email, p.private_token
    from santa_box.deliveries d
    join santa_box.participants p on p.id = d.giver_id
    where d.channel = 'email' and d.state = 'queued'
      and (d.poll_after is null or d.poll_after <= now())
      and (exchange is null or p.exchange_id = exchange)
      and (only_email is null or p.assignment_email = only_email)
    order by d.giver_id limit 1 for update of d skip locked
  )
  update santa_box.deliveries d set state = 'sending', provider = 'resend', attempted_at = now()
  from candidate c where d.giver_id = c.giver_id
  returning d.giver_id, c.assignment_email, c.private_token;
$$;

create function public.santa_finish_email(giver uuid, result text, message_id text)
returns void language sql security invoker set search_path = '' as $$
  update santa_box.deliveries
  set state = result, provider_id = message_id,
      poll_after = case when result = 'queued' then now() + interval '1 minute' end
  where giver_id = giver and channel = 'email' and state = 'sending';
$$;

revoke all on function public.santa_join_email(uuid, text, text, text),
  public.santa_claim_email(uuid, text), public.santa_finish_email(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.santa_join_email(uuid, text, text, text),
  public.santa_claim_email(uuid, text), public.santa_finish_email(uuid, text, text)
  to service_role;
