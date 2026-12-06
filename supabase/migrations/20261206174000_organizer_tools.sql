create table santa_box.invite_email_reservations (
  id uuid primary key default gen_random_uuid(),
  exchange_id uuid not null references santa_box.exchanges(id) on delete cascade,
  email text not null,
  unique (exchange_id, email)
);

create table santa_box.invite_email_limits (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  attempts integer not null
);

alter table santa_box.invite_email_reservations enable row level security;
alter table santa_box.invite_email_limits enable row level security;
grant select, insert, delete on santa_box.invite_email_reservations to service_role;
grant select, insert, update on santa_box.invite_email_limits to service_role;
grant delete on santa_box.exchanges to service_role;

create function public.santa_reserve_invite_email(owner uuid, exchange uuid, recipient text)
returns table (status text, reservation uuid, invite_token uuid)
language plpgsql security invoker set search_path = '' as $$
declare
  invitation uuid;
  reservation_id uuid;
  current_attempts integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner::text, 0));
  select e.invite into invitation from santa_box.exchanges e
    where e.id = exchange and e.owner_id = owner and e.drawn_at is null for update;
  if not found then return query select 'closed'::text, null::uuid, null::uuid; return; end if;
  if exists (select 1 from santa_box.invite_email_reservations r where r.exchange_id = exchange and r.email = recipient) then
    return query select 'duplicate'::text, null::uuid, null::uuid; return;
  end if;
  insert into santa_box.invite_email_limits as limits (owner_id, window_started_at, attempts)
    values (owner, now(), 1)
    on conflict (owner_id) do update
      set window_started_at = case when limits.window_started_at <= now() - interval '1 hour' then now() else limits.window_started_at end,
          attempts = case when limits.window_started_at <= now() - interval '1 hour' then 1 else limits.attempts + 1 end
      where limits.window_started_at <= now() - interval '1 hour' or limits.attempts < 20
    returning attempts into current_attempts;
  if current_attempts is null then return query select 'limited'::text, null::uuid, null::uuid; return; end if;
  insert into santa_box.invite_email_reservations (exchange_id, email)
    values (exchange, recipient) returning id into reservation_id;
  return query select 'ok'::text, reservation_id, invitation;
end;
$$;

create function public.santa_release_invite_email(owner uuid, reservation uuid)
returns void language sql security invoker set search_path = '' as $$
  delete from santa_box.invite_email_reservations r using santa_box.exchanges e
  where r.exchange_id = e.id and e.owner_id = owner and r.id = reservation;
$$;

create function public.santa_delete_exchange(owner uuid, exchange uuid)
returns boolean language sql security invoker set search_path = '' as $$
  with removed as (
    delete from santa_box.exchanges e where e.owner_id = owner and e.id = exchange returning e.id
  )
  select exists(select 1 from removed);
$$;

revoke all on function public.santa_reserve_invite_email(uuid, uuid, text),
  public.santa_release_invite_email(uuid, uuid), public.santa_delete_exchange(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.santa_reserve_invite_email(uuid, uuid, text),
  public.santa_release_invite_email(uuid, uuid), public.santa_delete_exchange(uuid, uuid)
  to service_role;
