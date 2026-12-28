create index participants_recovery_email_idx on santa_box.participants (assignment_email)
  where assignment_email is not null;

create table santa_box.recovery_requests (
  email_hash bytea primary key,
  requested_at timestamptz not null
);

create table santa_box.recovery_links (
  token_hash bytea primary key,
  participant_id uuid not null references santa_box.participants(id) on delete cascade,
  expires_at timestamptz not null
);

alter table santa_box.recovery_requests enable row level security;
alter table santa_box.recovery_links enable row level security;
grant select, insert, update, delete on santa_box.recovery_requests to service_role;
grant select, insert, delete on santa_box.recovery_links to service_role;

create function public.santa_request_guest_recovery(email text)
returns table (recovery_token uuid, exchange_name text)
language plpgsql security invoker set search_path = '' as $$
declare
  email_hash bytea := sha256(convert_to(email, 'UTF8'));
begin
  if email is null or char_length(email) not between 3 and 254 then return; end if;
  -- Use a shared limit in addition to the per-address cooldown.
  perform pg_advisory_xact_lock(420205, 11);
  delete from santa_box.recovery_requests where requested_at <= now() - interval '15 minutes';
  if (select count(*) from santa_box.recovery_requests) >= 200 then return; end if;
  insert into santa_box.recovery_requests values (email_hash, now())
  on conflict do nothing;
  if not found then return; end if;

  delete from santa_box.recovery_links where expires_at <= now();
  return query
  with candidates as materialized (
    select p.id, e.name, gen_random_uuid() as token
    from santa_box.participants p
    join santa_box.exchanges e on e.id = p.exchange_id
    where p.assignment_email = email
    order by e.created_at desc, p.id
    limit 25
  ), saved as (
    insert into santa_box.recovery_links
    select sha256(uuid_send(c.token)), c.id, now() + interval '30 minutes'
    from candidates c
    returning participant_id
  )
  select c.token, c.name from candidates c join saved s on s.participant_id = c.id;
end;
$$;

create function public.santa_redeem_guest_recovery(recovery_token uuid)
returns uuid language sql security invoker set search_path = '' as $$
  with redeemed as (
    delete from santa_box.recovery_links l
    where l.token_hash = sha256(uuid_send(recovery_token)) and l.expires_at > now()
    returning participant_id
  )
  select p.private_token from redeemed r join santa_box.participants p on p.id = r.participant_id;
$$;

revoke all on function public.santa_request_guest_recovery(text), public.santa_redeem_guest_recovery(uuid)
  from public, anon, authenticated;
grant execute on function public.santa_request_guest_recovery(text), public.santa_redeem_guest_recovery(uuid)
  to service_role;
