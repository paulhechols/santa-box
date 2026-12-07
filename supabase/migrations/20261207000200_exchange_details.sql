alter table santa_box.exchanges
  add column budget_cents integer check (budget_cents between 0 and 10000000),
  add column event_date date,
  add column event_time time,
  add column time_zone text,
  add column location text check (char_length(location) <= 300),
  add column notes text check (char_length(notes) <= 2000),
  add column daily_digest boolean not null default false,
  add column digest_started_at timestamptz,
  add column reminder_on date,
  add column last_assignment_resend timestamptz;

create function santa_box.exchange_details(e santa_box.exchanges)
returns jsonb language sql immutable security invoker set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'budget_cents', e.budget_cents, 'event_date', e.event_date, 'event_time', e.event_time,
    'time_zone', e.time_zone, 'location', e.location, 'notes', e.notes
  ));
$$;

create function public.santa_exchange_details(invite_token uuid default null, guest_token uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select santa_box.exchange_details(e) || jsonb_build_object('exchange_name', e.name) from santa_box.exchanges e
  where (guest_token is null and e.invite = invite_token)
    or (invite_token is null and exists (
      select 1 from santa_box.participants p where p.private_token = guest_token and p.exchange_id = e.id
    ));
$$;

create function public.santa_exchange_settings(owner uuid, exchange uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select santa_box.exchange_details(e) || jsonb_build_object(
    'name', e.name, 'daily_digest', e.daily_digest, 'reminder_on', e.reminder_on, 'drawn_at', e.drawn_at
  ) from santa_box.exchanges e where e.owner_id = owner and e.id = exchange;
$$;

create function public.santa_save_details(owner uuid, exchange uuid, exchange_name text,
  budget integer, day date, local_time time, zone text, venue text, message text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if zone is not null and not exists (select 1 from pg_timezone_names where name = zone) then return false; end if;
  if local_time is not null and zone is null then return false; end if;
  update santa_box.exchanges set name = exchange_name, budget_cents = budget,
    event_date = day, event_time = local_time, time_zone = zone, location = venue, notes = message
  where id = exchange and owner_id = owner
    and (zone is not null or (not daily_digest and reminder_on is null));
  return found;
end;
$$;

create function public.santa_save_email_preferences(owner uuid, exchange uuid, digest boolean, reminder date)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update santa_box.exchanges set daily_digest = digest, reminder_on = reminder,
    digest_started_at = case when digest then coalesce(digest_started_at, now()) end
  where id = exchange and owner_id = owner and drawn_at is null
    and (not digest and reminder is null or time_zone is not null);
  return found;
end;
$$;

revoke all on function santa_box.exchange_details(santa_box.exchanges),
  public.santa_exchange_details(uuid, uuid), public.santa_exchange_settings(uuid, uuid),
  public.santa_save_details(uuid, uuid, text, integer, date, time, text, text, text),
  public.santa_save_email_preferences(uuid, uuid, boolean, date) from public, anon, authenticated;
grant execute on function santa_box.exchange_details(santa_box.exchanges),
  public.santa_exchange_details(uuid, uuid), public.santa_exchange_settings(uuid, uuid),
  public.santa_save_details(uuid, uuid, text, integer, date, time, text, text, text),
  public.santa_save_email_preferences(uuid, uuid, boolean, date) to service_role;
