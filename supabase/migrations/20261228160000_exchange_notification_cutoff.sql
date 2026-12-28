-- The event date is the first local day without automatic notifications.
create function santa_box.before_exchange_date(day date, zone text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select day is null or (now() at time zone coalesce(zone, 'America/Chicago'))::date < day;
$$;

revoke all on function santa_box.before_exchange_date(date, text) from public, anon, authenticated;
grant execute on function santa_box.before_exchange_date(date, text) to service_role;

create or replace function public.santa_queue_due_updates(only_email text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into santa_box.exchange_email_jobs(exchange_id, kind, slot, recipient)
    select e.id, 'digest', santa_box.due_digest_day(e.time_zone)::text, lower(u.email)
    from santa_box.exchanges e join auth.users u on u.id = e.owner_id
    where e.drawn_at is null and santa_box.before_exchange_date(e.event_date, e.time_zone)
      and e.daily_digest and e.time_zone is not null and u.email is not null
      and (santa_box.due_digest_day(e.time_zone) + time '09:00') at time zone e.time_zone >= e.digest_started_at
      and (only_email is null or lower(u.email) = only_email)
    on conflict (exchange_id, kind, slot, recipient) do nothing;
  insert into santa_box.exchange_email_jobs(exchange_id, kind, slot, recipient, scheduled)
    select e.id, 'reminder', 'invitation', p.email, true
    from santa_box.exchanges e cross join lateral santa_box.pending_invites(e.id) p
    where e.drawn_at is null and santa_box.before_exchange_date(e.event_date, e.time_zone)
      and e.reminder_on is not null and e.time_zone is not null
      and (e.reminder_on + time '09:00') at time zone e.time_zone <= now()
      and (only_email is null or p.email = only_email)
    on conflict (exchange_id, kind, slot, recipient) do nothing;
end;
$$;

create or replace function public.santa_claim_update(exchange uuid, only_email text)
returns table (id uuid, kind text, email text, exchange_name text, invite uuid, details jsonb, joined text[], pending text[])
language sql security invoker set search_path = '' as $$
  with candidate as (
    select j.id, e as exchange_row
    from santa_box.exchange_email_jobs j
    join santa_box.exchanges e on e.id = j.exchange_id
    where j.state = 'queued' and e.drawn_at is null
      and ((j.kind = 'reminder' and not j.scheduled) or santa_box.before_exchange_date(e.event_date, e.time_zone))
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

create or replace function public.santa_recheck_update(job uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from santa_box.exchange_email_jobs j join santa_box.exchanges e on e.id = j.exchange_id
    where j.id = job and j.state = 'sending' and e.drawn_at is null
      and ((j.kind = 'reminder' and not j.scheduled) or santa_box.before_exchange_date(e.event_date, e.time_zone))
      and (j.kind = 'reminder' and (not j.scheduled or (e.reminder_on + time '09:00') at time zone e.time_zone <= now()) and exists (select 1 from santa_box.pending_invites(e.id) p where p.email = j.recipient)
        or j.kind = 'digest' and e.daily_digest and j.slot = santa_box.due_digest_day(e.time_zone)::text
        and (santa_box.due_digest_day(e.time_zone) + time '09:00') at time zone e.time_zone >= e.digest_started_at)
  );
$$;

create or replace function public.santa_edit_wishlist(guest_token uuid, new_wishlist text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  guest santa_box.participants;
  notify_giver boolean;
  before_hash bytea;
  after_hash bytea;
begin
  if new_wishlist is null or char_length(new_wishlist) > 2000 then return false; end if;
  -- Serialize with the draw so edits before it are included in the initial assignment.
  select e.drawn_at is not null and santa_box.before_exchange_date(e.event_date, e.time_zone) into notify_giver
  from santa_box.exchanges e join santa_box.participants p on p.exchange_id = e.id
  where p.private_token = guest_token for share of e;
  if not found then return false; end if;

  select * into guest from santa_box.participants where private_token = guest_token for update;
  if not found then return false; end if;
  if guest.wishlist = new_wishlist then return true; end if;

  update santa_box.participants set wishlist = new_wishlist where id = guest.id;

  if notify_giver and exists (
    select 1 from santa_box.assignments a join santa_box.participants giver on giver.id = a.giver_id
    where a.recipient_id = guest.id and giver.assignment_email is not null
  ) then
    before_hash := santa_box.wishlist_hash(guest.wishlist);
    after_hash := santa_box.wishlist_hash(new_wishlist);
    if before_hash <> after_hash then
      insert into santa_box.wishlist_update_emails as q (recipient_id, baseline, latest, due_at)
      values (guest.id, before_hash, after_hash, clock_timestamp() + interval '15 minutes')
      on conflict (recipient_id) do update set latest = excluded.latest,
        due_at = case when q.claimed is null and q.baseline = excluded.latest then null else excluded.due_at end;
    end if;
  end if;
  return true;
end;
$$;

create or replace function public.santa_claim_wishlist_email(only_email text)
returns table (id uuid, email text, private_token uuid)
language sql security invoker set search_path = '' as $$
  with candidate as (
    select q.recipient_id, giver.assignment_email, giver.private_token
    from santa_box.wishlist_update_emails q
    join santa_box.assignments a on a.recipient_id = q.recipient_id
    join santa_box.participants giver on giver.id = a.giver_id
    join santa_box.exchanges e on e.id = a.exchange_id
    where santa_box.before_exchange_date(e.event_date, e.time_zone) and q.due_at <= now() and q.latest <> q.baseline
      and (q.lease_until is null or q.lease_until <= now())
      -- Keep retries inside the provider's idempotency window.
      and (q.claimed is distinct from q.latest or q.first_claimed_at > now() - interval '1 hour')
      and giver.assignment_email is not null
      and (only_email is null or giver.assignment_email = only_email)
    order by q.due_at, q.recipient_id
    limit 1 for update of q skip locked
  )
  update santa_box.wishlist_update_emails q set
    job_id = case when q.claimed = q.latest and q.first_claimed_at > now() - interval '1 hour'
      then q.job_id else gen_random_uuid() end,
    first_claimed_at = case when q.claimed = q.latest and q.first_claimed_at > now() - interval '1 hour'
      then q.first_claimed_at else now() end,
    claimed = q.latest, lease_until = now() + interval '2 minutes'
  from candidate c where q.recipient_id = c.recipient_id
  returning q.job_id, c.assignment_email, c.private_token;
$$;

create or replace function public.santa_recheck_wishlist_email(job uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from santa_box.wishlist_update_emails q
    join santa_box.assignments a on a.recipient_id = q.recipient_id
    join santa_box.exchanges e on e.id = a.exchange_id
    where santa_box.before_exchange_date(e.event_date, e.time_zone) and q.job_id = job and q.lease_until > now()
      and q.due_at <= now() and q.claimed = q.latest
  );
$$;
