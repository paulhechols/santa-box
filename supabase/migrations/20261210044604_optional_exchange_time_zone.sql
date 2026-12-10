create or replace function public.santa_save_details(owner uuid, exchange uuid, exchange_name text,
  budget integer, day date, local_time time, zone text, venue text, message text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if zone is not null and not exists (select 1 from pg_timezone_names where name = zone) then return false; end if;
  update santa_box.exchanges set name = exchange_name, budget_cents = budget,
    event_date = day, event_time = local_time, time_zone = zone, location = venue, notes = message
  where id = exchange and owner_id = owner
    and (zone is not null or (not daily_digest and reminder_on is null));
  return found;
end;
$$;
