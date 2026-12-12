create or replace function public.santa_save_email_preferences(owner uuid, exchange uuid, digest boolean, reminder date)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update santa_box.exchanges set daily_digest = digest, reminder_on = reminder,
    digest_started_at = case when digest then coalesce(digest_started_at, now()) end,
    time_zone = case when digest or reminder is not null
      then coalesce(time_zone, 'America/Chicago') else time_zone end
  where id = exchange and owner_id = owner and drawn_at is null;
  return found;
end;
$$;
