create table santa_box.draw_exclusions (
  id uuid primary key default gen_random_uuid(),
  exchange_id uuid not null references santa_box.exchanges(id) on delete cascade,
  giver_id uuid not null,
  requested_name text not null check (char_length(btrim(requested_name)) between 1 and 80),
  mutual boolean not null,
  organizer_added boolean not null default false,
  target_id uuid,
  skipped boolean not null default false,
  check (target_id is null or (target_id <> giver_id and not skipped)),
  foreign key (exchange_id, giver_id) references santa_box.participants(exchange_id, id) on delete cascade,
  foreign key (exchange_id, target_id) references santa_box.participants(exchange_id, id) on delete cascade
);
create index draw_exclusions_exchange_idx on santa_box.draw_exclusions(exchange_id);
alter table santa_box.draw_exclusions enable row level security;
grant select, insert, update, delete on santa_box.draw_exclusions to service_role;

create function santa_box.normalized_name(value text) returns text
language sql immutable security invoker set search_path = '' as $$
  select lower(btrim(regexp_replace(value, '[[:space:]]+', ' ', 'g')));
$$;

create function santa_box.exclusion_candidates(exchange uuid, giver uuid, requested text)
returns uuid[] language sql stable security invoker set search_path = '' as $$
  select coalesce(array_agg(p.id order by p.name, p.id), '{}'::uuid[])
  from santa_box.participants p
  where p.exchange_id = exchange and p.id <> giver and case
    when strpos(santa_box.normalized_name(requested), ' ') = 0
      then split_part(santa_box.normalized_name(p.name), ' ', 1) = santa_box.normalized_name(requested)
    else santa_box.normalized_name(p.name) = santa_box.normalized_name(requested)
  end;
$$;

create function santa_box.write_guest_exclusions(exchange uuid, giver uuid, partner text, others text[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if char_length(partner) > 80 or coalesce(cardinality(others), 0) > 10 then
    raise exception 'Invalid draw exclusions';
  end if;
  delete from santa_box.draw_exclusions where exchange_id = exchange and giver_id = giver and not organizer_added
    and not (
      mutual and santa_box.normalized_name(requested_name) = coalesce(santa_box.normalized_name(partner), '')
      or not mutual and santa_box.normalized_name(requested_name) in (
        select santa_box.normalized_name(o) from unnest(others) o
      )
    );
  insert into santa_box.draw_exclusions(exchange_id, giver_id, requested_name, mutual)
  select exchange, giver, min(trim(raw)), is_mutual
  from (select partner as raw, true as is_mutual union all select unnest(others), false) supplied
  where nullif(btrim(raw), '') is not null and not exists (
    select 1 from santa_box.draw_exclusions q where q.exchange_id = exchange and q.giver_id = giver
      and not q.organizer_added and q.mutual = is_mutual
      and santa_box.normalized_name(q.requested_name) = santa_box.normalized_name(raw)
  )
  group by santa_box.normalized_name(raw), is_mutual;
end;
$$;

create function public.santa_join_with_exclusions(invite_token uuid, guest_name text, guest_wishlist text,
  email text, partner text, others text[])
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  token uuid;
  guest santa_box.participants%rowtype;
begin
  token := public.santa_join_email(invite_token, guest_name, guest_wishlist, email);
  if token is null then return null; end if;
  select * into guest from santa_box.participants where private_token = token;
  perform santa_box.write_guest_exclusions(guest.exchange_id, guest.id, partner, others);
  return token;
end;
$$;

create function public.santa_guest_exclusions(guest_token uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('name', e.name,
    'partner', coalesce((select requested_name from santa_box.draw_exclusions x where x.giver_id = p.id and x.mutual and not x.organizer_added limit 1), ''),
    'others', coalesce((select jsonb_agg(requested_name order by requested_name) from santa_box.draw_exclusions x where x.giver_id = p.id and not x.mutual and not x.organizer_added), '[]'::jsonb))
  from santa_box.participants p join santa_box.exchanges e on e.id = p.exchange_id
  where p.private_token = guest_token and e.drawn_at is null;
$$;

create function public.santa_save_guest_exclusions(guest_token uuid, partner text, others text[])
returns boolean language plpgsql security invoker set search_path = '' as $$
declare guest santa_box.participants%rowtype;
begin
  select p.* into guest from santa_box.participants p
  join santa_box.exchanges e on e.id = p.exchange_id
  where p.private_token = guest_token and e.drawn_at is null for update of e;
  if not found then return false; end if;
  perform santa_box.write_guest_exclusions(guest.exchange_id, guest.id, partner, others);
  return true;
end;
$$;

create function public.santa_review_exclusions(owner uuid, exchange uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('name', e.name, 'count', count_data.roster_size,
    'roster', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by p.name, p.id)
      from santa_box.participants p where p.exchange_id = e.id), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(jsonb_build_object(
      'id', x.id, 'giver_id', x.giver_id, 'name', x.requested_name, 'mutual', x.mutual,
      'target_id', x.target_id, 'skipped', x.skipped, 'organizer_added', x.organizer_added,
      'candidates', santa_box.exclusion_candidates(e.id, x.giver_id, x.requested_name)
    ) order by x.id) from santa_box.draw_exclusions x where x.exchange_id = e.id), '[]'::jsonb))
  from santa_box.exchanges e
  cross join lateral (select count(*) roster_size from santa_box.participants where exchange_id = e.id) count_data
  where e.id = exchange and e.owner_id = owner and e.drawn_at is null;
$$;

create function public.santa_resolve_exclusion(owner uuid, exchange uuid, request uuid, target uuid, skip boolean)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from santa_box.exchanges where id = exchange and owner_id = owner and drawn_at is null for update;
  if not found then return false; end if;
  update santa_box.draw_exclusions x set target_id = target, skipped = skip
  where x.exchange_id = exchange and x.id = request and
    (target is null or (not skip and target <> x.giver_id and exists (
      select 1 from santa_box.participants p where p.exchange_id = exchange and p.id = target
    )));
  return found;
end;
$$;

create function public.santa_add_organizer_exclusion(owner uuid, exchange uuid, giver uuid, target uuid, both_ways boolean)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from santa_box.exchanges where id = exchange and owner_id = owner and drawn_at is null for update;
  if not found or target = giver then return false; end if;
  insert into santa_box.draw_exclusions(exchange_id, giver_id, requested_name, mutual, organizer_added, target_id)
  select exchange, g.id, t.name, both_ways, true, t.id
  from santa_box.participants g join santa_box.participants t on t.exchange_id = g.exchange_id
  where g.exchange_id = exchange and g.id = giver and t.id = target
    and not exists (select 1 from santa_box.draw_exclusions x where x.exchange_id = exchange
      and x.giver_id = giver and x.target_id = target and x.mutual = both_ways and not x.skipped);
  return found;
end;
$$;

create or replace function public.santa_draw(owner uuid, exchange uuid)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  already_drawn timestamptz;
  guests uuid[];
  recipients uuid[];
  blocked jsonb := '{}'::jsonb;
  request record;
  candidate uuid;
  n integer;
  paired_giver integer[];
  paired_recipient integer[];
  parent_recipient integer[];
  seen_giver boolean[];
  queue integer[];
  advance integer;
  giver_index integer;
  recipient_index integer;
  free_recipient integer;
  prior_recipient integer;
begin
  select drawn_at into already_drawn from santa_box.exchanges where id = exchange and owner_id = owner for update;
  if not found then return 'missing'; end if;
  if already_drawn is not null then return 'drawn'; end if;
  select array_agg(id order by random()) into guests from santa_box.participants where exchange_id = exchange;
  n := coalesce(cardinality(guests), 0);
  if n < 2 then return 'too_few'; end if;

  for request in select * from santa_box.draw_exclusions where exchange_id = exchange and not skipped loop
    candidate := request.target_id;
    if candidate is null then
      declare matches uuid[] := santa_box.exclusion_candidates(exchange, request.giver_id, request.requested_name);
      begin
        if cardinality(matches) <> 1 then return 'unresolved'; end if;
        candidate := matches[1];
      end;
    end if;
    blocked := blocked || jsonb_build_object(request.giver_id::text || ':' || candidate::text, true);
    if request.mutual then
      blocked := blocked || jsonb_build_object(candidate::text || ':' || request.giver_id::text, true);
    end if;
  end loop;

  if blocked = '{}'::jsonb then
    insert into santa_box.assignments (exchange_id, giver_id, recipient_id)
      select exchange, guests[i], guests[i % n + 1] from generate_subscripts(guests, 1) as positions(i);
  else
    select array_agg(id order by random()) into recipients from unnest(guests) as g(id);
    paired_giver := array_fill(0, array[n]);
    paired_recipient := array_fill(0, array[n]);

    -- Each alternating-path search grows the current bipartite matching by one.
    for root in 1..n loop
      parent_recipient := array_fill(0, array[n]);
      seen_giver := array_fill(false, array[n]);
      seen_giver[root] := true;
      queue := array[root];
      advance := 1;
      free_recipient := 0;
      while advance <= cardinality(queue) and free_recipient = 0 loop
        giver_index := queue[advance];
        advance := advance + 1;
        for r in 1..n loop
          if parent_recipient[r] <> 0 or guests[giver_index] = recipients[r]
            or blocked ? (guests[giver_index]::text || ':' || recipients[r]::text) then continue; end if;
          parent_recipient[r] := giver_index;
          if paired_giver[r] = 0 then free_recipient := r; exit; end if;
          if not seen_giver[paired_giver[r]] then
            seen_giver[paired_giver[r]] := true;
            queue := array_append(queue, paired_giver[r]);
          end if;
        end loop;
      end loop;
      if free_recipient = 0 then return 'impossible'; end if;
      recipient_index := free_recipient;
      while recipient_index <> 0 loop
        giver_index := parent_recipient[recipient_index];
        prior_recipient := paired_recipient[giver_index];
        paired_giver[recipient_index] := giver_index;
        paired_recipient[giver_index] := recipient_index;
        recipient_index := prior_recipient;
      end loop;
    end loop;

    insert into santa_box.assignments (exchange_id, giver_id, recipient_id)
      select exchange, guests[i], recipients[paired_recipient[i]] from generate_subscripts(guests, 1) as positions(i);
  end if;
  insert into santa_box.deliveries (giver_id, channel)
    select id, 'email' from santa_box.participants where exchange_id = exchange and assignment_email is not null;
  update santa_box.exchanges set drawn_at = now() where id = exchange;
  return 'ok';
end;
$$;

revoke all on function santa_box.normalized_name(text), santa_box.exclusion_candidates(uuid, uuid, text),
  santa_box.write_guest_exclusions(uuid, uuid, text, text[]),
  public.santa_join_with_exclusions(uuid, text, text, text, text, text[]), public.santa_guest_exclusions(uuid),
  public.santa_save_guest_exclusions(uuid, text, text[]), public.santa_review_exclusions(uuid, uuid),
  public.santa_resolve_exclusion(uuid, uuid, uuid, uuid, boolean),
  public.santa_add_organizer_exclusion(uuid, uuid, uuid, uuid, boolean)
  from public, anon, authenticated;
grant execute on function santa_box.normalized_name(text), santa_box.exclusion_candidates(uuid, uuid, text),
  santa_box.write_guest_exclusions(uuid, uuid, text, text[]),
  public.santa_join_with_exclusions(uuid, text, text, text, text, text[]), public.santa_guest_exclusions(uuid),
  public.santa_save_guest_exclusions(uuid, text, text[]), public.santa_review_exclusions(uuid, uuid),
  public.santa_resolve_exclusion(uuid, uuid, uuid, uuid, boolean),
  public.santa_add_organizer_exclusion(uuid, uuid, uuid, uuid, boolean)
  to service_role;
