alter table santa_box.invite_email_reservations add column accepted_at timestamptz;
grant update (accepted_at) on santa_box.invite_email_reservations to service_role;
alter table santa_box.deliveries add column send_version integer not null default 0;

create table santa_box.exchange_email_jobs (
  id uuid primary key default gen_random_uuid(),
  exchange_id uuid not null references santa_box.exchanges(id) on delete cascade,
  kind text not null check (kind in ('reminder', 'digest')),
  slot text not null,
  recipient text not null,
  state text not null default 'queued' check (state in ('queued', 'sending', 'accepted', 'failed', 'unknown', 'cancelled')),
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  scheduled boolean not null default false,
  unique (exchange_id, kind, slot, recipient)
);
create index exchange_email_jobs_queued on santa_box.exchange_email_jobs(created_at) where state = 'queued';
alter table santa_box.exchange_email_jobs enable row level security;
grant select, insert, update on santa_box.exchange_email_jobs to service_role;

create function public.santa_accept_invitation(owner uuid, reservation uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update santa_box.invite_email_reservations r set accepted_at = coalesce(r.accepted_at, now())
  from santa_box.exchanges e where e.id = r.exchange_id and e.owner_id = owner and r.id = reservation;
  return found;
end;
$$;

create function santa_box.pending_invites(exchange uuid)
returns table (email text)
language sql stable security invoker set search_path = '' as $$
  select r.email from santa_box.invite_email_reservations r
  where r.exchange_id = exchange and r.accepted_at is not null and not exists (
    select 1 from santa_box.participants p where p.exchange_id = exchange and p.assignment_email = r.email
  );
$$;

create function public.santa_queue_reminders(owner uuid, exchange uuid, only_email text)
returns integer language plpgsql security invoker set search_path = '' as $$
declare total integer;
begin
  perform 1 from santa_box.exchanges where id = exchange and owner_id = owner and drawn_at is null for update;
  if not found then return -1; end if;
  insert into santa_box.exchange_email_jobs as j(exchange_id, kind, slot, recipient)
    select exchange, 'reminder', 'invitation', p.email from santa_box.pending_invites(exchange) p
    where only_email is null or p.email = only_email
    on conflict (exchange_id, kind, slot, recipient) do update set state = 'queued', processed_at = null, scheduled = false
    where j.state = 'failed' or (j.state = 'queued' and j.scheduled);
  get diagnostics total = row_count;
  return total;
end;
$$;

-- The most recent scheduled local day can be yesterday when cron runs before 9 a.m.
create function santa_box.due_digest_day(zone text)
returns date language sql stable strict security invoker set search_path = '' as $$
  select ((now() at time zone zone) - interval '9 hours')::date;
$$;

create function public.santa_queue_due_updates(only_email text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into santa_box.exchange_email_jobs(exchange_id, kind, slot, recipient)
    select e.id, 'digest', santa_box.due_digest_day(e.time_zone)::text, lower(u.email)
    from santa_box.exchanges e join auth.users u on u.id = e.owner_id
    where e.drawn_at is null and e.daily_digest and e.time_zone is not null and u.email is not null
      and (santa_box.due_digest_day(e.time_zone) + time '09:00') at time zone e.time_zone >= e.digest_started_at
      and (only_email is null or lower(u.email) = only_email)
    on conflict (exchange_id, kind, slot, recipient) do nothing;
  insert into santa_box.exchange_email_jobs(exchange_id, kind, slot, recipient, scheduled)
    select e.id, 'reminder', 'invitation', p.email, true
    from santa_box.exchanges e cross join lateral santa_box.pending_invites(e.id) p
    where e.drawn_at is null and e.reminder_on is not null and e.time_zone is not null
      and (e.reminder_on + time '09:00') at time zone e.time_zone <= now()
      and (only_email is null or p.email = only_email)
    on conflict (exchange_id, kind, slot, recipient) do nothing;
end;
$$;

create function public.santa_claim_update(exchange uuid, only_email text)
returns table (id uuid, kind text, email text, exchange_name text, invite uuid, details jsonb, joined text[], pending text[])
language sql security invoker set search_path = '' as $$
  with candidate as (
    select j.id, e as exchange_row
    from santa_box.exchange_email_jobs j
    join santa_box.exchanges e on e.id = j.exchange_id
    where j.state = 'queued' and e.drawn_at is null
      and (exchange is null or j.exchange_id = exchange)
      and (only_email is null or j.recipient = only_email)
      and (j.kind = 'reminder' and (not j.scheduled or (e.reminder_on + time '09:00') at time zone e.time_zone <= now()) and exists (
        select 1 from santa_box.pending_invites(e.id) p where p.email = j.recipient
      ) or j.kind = 'digest' and e.daily_digest and j.slot = santa_box.due_digest_day(e.time_zone)::text
        and (santa_box.due_digest_day(e.time_zone) + time '09:00') at time zone e.time_zone >= e.digest_started_at)
    order by j.created_at, j.id limit 1 for update of j skip locked
  )
  update santa_box.exchange_email_jobs j set state = 'sending', processed_at = now()
  from candidate c where j.id = c.id
  returning j.id, j.kind, j.recipient, (c.exchange_row).name, (c.exchange_row).invite,
    santa_box.exchange_details(c.exchange_row),
    case when j.kind = 'digest' then array(
      select p.name from santa_box.participants p where p.exchange_id = j.exchange_id order by p.name
    ) else '{}'::text[] end,
    case when j.kind = 'digest' then array(
      select p.email from santa_box.pending_invites(j.exchange_id) p order by p.email
    ) else '{}'::text[] end;
$$;

create function public.santa_finish_update(job uuid, result text)
returns void language sql security invoker set search_path = '' as $$
  update santa_box.exchange_email_jobs j set state = result, processed_at = now() where j.id = job and j.state = 'sending';
$$;

create function public.santa_recheck_update(job uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from santa_box.exchange_email_jobs j join santa_box.exchanges e on e.id = j.exchange_id
    where j.id = job and j.state = 'sending' and e.drawn_at is null
      and (j.kind = 'reminder' and (not j.scheduled or (e.reminder_on + time '09:00') at time zone e.time_zone <= now()) and exists (select 1 from santa_box.pending_invites(e.id) p where p.email = j.recipient)
        or j.kind = 'digest' and e.daily_digest and j.slot = santa_box.due_digest_day(e.time_zone)::text
        and (santa_box.due_digest_day(e.time_zone) + time '09:00') at time zone e.time_zone >= e.digest_started_at)
  );
$$;

create function public.santa_request_assignment_resend(owner uuid, exchange uuid, only_email text)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  last_request timestamptz;
  total integer;
begin
  select last_assignment_resend into last_request from santa_box.exchanges
  where id = exchange and owner_id = owner and drawn_at is not null for update;
  if not found then return -1; end if;
  if last_request > now() - interval '10 minutes' then return -2; end if;
  insert into santa_box.deliveries as d(giver_id, channel, send_version)
    select a.giver_id, 'email', 1 from santa_box.assignments a
    join santa_box.participants p on p.id = a.giver_id
    where a.exchange_id = exchange and p.assignment_email is not null
      and (only_email is null or p.assignment_email = only_email)
    on conflict (giver_id) do update set channel = 'email', state = 'queued',
      provider = null, provider_id = null, attempted_at = null, poll_after = null, send_version = d.send_version + 1
    where d.state not in ('queued', 'sending') or (d.state = 'sending' and d.attempted_at < now() - interval '10 minutes');
  get diagnostics total = row_count;
  if total > 0 then update santa_box.exchanges set last_assignment_resend = now() where id = exchange; end if;
  return total;
end;
$$;

create function public.santa_claim_assignment_email(exchange uuid, only_email text)
returns table (giver_id uuid, email text, private_token uuid, send_version integer, exchange_name text, details jsonb)
language sql security invoker set search_path = '' as $$
  with candidate as (
    select d.giver_id, p.assignment_email, p.private_token, e as exchange_row
    from santa_box.deliveries d join santa_box.participants p on p.id = d.giver_id
    join santa_box.exchanges e on e.id = p.exchange_id
    where d.channel = 'email' and d.state = 'queued' and (d.poll_after is null or d.poll_after <= now())
      and (exchange is null or p.exchange_id = exchange) and (only_email is null or p.assignment_email = only_email)
    order by d.giver_id limit 1 for update of d skip locked
  )
  update santa_box.deliveries d set state = 'sending', provider = 'resend', attempted_at = now()
  from candidate c where d.giver_id = c.giver_id
  returning d.giver_id, c.assignment_email, c.private_token, d.send_version, (c.exchange_row).name, santa_box.exchange_details(c.exchange_row);
$$;

create function public.santa_finish_assignment_email(giver uuid, version integer, result text, message_id text)
returns void language sql security invoker set search_path = '' as $$
  update santa_box.deliveries set state = result, provider_id = message_id,
    poll_after = case when result = 'queued' then now() + interval '1 minute' end
  where giver_id = giver and send_version = version and channel = 'email' and state = 'sending';
$$;

revoke all on function santa_box.pending_invites(uuid), santa_box.due_digest_day(text),
  public.santa_accept_invitation(uuid, uuid), public.santa_queue_reminders(uuid, uuid, text),
  public.santa_queue_due_updates(text), public.santa_claim_update(uuid, text), public.santa_finish_update(uuid, text),
  public.santa_recheck_update(uuid), public.santa_request_assignment_resend(uuid, uuid, text),
  public.santa_claim_assignment_email(uuid, text), public.santa_finish_assignment_email(uuid, integer, text, text)
  from public, anon, authenticated;
grant execute on function santa_box.pending_invites(uuid), santa_box.due_digest_day(text),
  public.santa_accept_invitation(uuid, uuid), public.santa_queue_reminders(uuid, uuid, text),
  public.santa_queue_due_updates(text), public.santa_claim_update(uuid, text), public.santa_finish_update(uuid, text),
  public.santa_recheck_update(uuid), public.santa_request_assignment_resend(uuid, uuid, text),
  public.santa_claim_assignment_email(uuid, text), public.santa_finish_assignment_email(uuid, integer, text, text)
  to service_role;
grant usage on schema auth to service_role;
grant select (id,email) on auth.users to service_role;
