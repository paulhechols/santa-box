create function public.santa_create_configured_exchange(owner uuid, exchange_name text,
  budget integer, day date, local_time time, zone text, venue text, message text, digest boolean, reminder date)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  exchange_id uuid;
begin
  exchange_id := public.santa_create_with_id(owner, exchange_name);
  if not public.santa_save_details(owner, exchange_id, exchange_name, budget, day, local_time, zone, venue, message)
     or not public.santa_save_email_preferences(owner, exchange_id, digest, reminder) then
    raise exception 'Invalid gift exchange settings' using errcode = '22023';
  end if;
  return exchange_id;
end;
$$;

create function public.santa_organizer_cards(owner uuid, only_email text, selected_exchange uuid default null)
returns table (id uuid, name text, invite uuid, drawn_at timestamptz, participants bigint, delivery jsonb,
  details jsonb, pending_invites bigint, eligible_reminders bigint, exclusions_to_review bigint)
language sql stable security invoker set search_path = '' as $$
  select d.*, santa_box.exchange_details(e),
    case when e.drawn_at is null then (select count(*) from santa_box.pending_invites(e.id)) else 0 end,
    case when e.drawn_at is null then (
      select count(*) from santa_box.pending_invites(e.id) p
      where (only_email is null or p.email = only_email)
        and not exists (
          select 1 from santa_box.exchange_email_jobs j
          where j.exchange_id = e.id and j.kind = 'reminder' and j.slot = 'invitation' and j.recipient = p.email
            and not (j.state = 'failed' or (j.state = 'queued' and j.scheduled))
        )
    ) else 0 end,
    case when e.drawn_at is null then (
      select count(*) from santa_box.draw_exclusions x
      where x.exchange_id = e.id and not x.skipped and x.target_id is null
        and cardinality(santa_box.exclusion_candidates(e.id, x.giver_id, x.requested_name)) <> 1
    ) else 0 end
  from public.santa_dashboard(owner) d
  join santa_box.exchanges e on e.id = d.id and e.owner_id = owner
  where selected_exchange is null or e.id = selected_exchange
  order by e.created_at desc, e.id;
$$;

revoke all on function public.santa_create_configured_exchange(uuid, text, integer, date, time, text, text, text, boolean, date),
  public.santa_organizer_cards(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.santa_create_configured_exchange(uuid, text, integer, date, time, text, text, text, boolean, date),
  public.santa_organizer_cards(uuid, text, uuid) to service_role;
