create table santa_box.wishlist_update_emails (
  recipient_id uuid primary key references santa_box.assignments (recipient_id) on delete cascade,
  baseline bytea not null,
  latest bytea not null,
  due_at timestamptz,
  job_id uuid not null default gen_random_uuid() unique,
  claimed bytea,
  first_claimed_at timestamptz,
  lease_until timestamptz
);

create index wishlist_update_emails_due_idx on santa_box.wishlist_update_emails (due_at) where due_at is not null;
alter table santa_box.wishlist_update_emails enable row level security;
grant select, insert, update on santa_box.wishlist_update_emails to service_role;

create function santa_box.wishlist_hash(value text)
returns bytea language sql immutable strict security invoker set search_path = '' as $$
  select sha256(convert_to(coalesce(string_agg(item, E'\n' order by position), ''), 'UTF8'))
  from (
    select btrim(line, E' \t\r') as item, position
    from unnest(string_to_array(value, E'\n')) with ordinality as lines(line, position)
  ) normalized
  where item <> '';
$$;

create or replace function public.santa_edit_wishlist(guest_token uuid, new_wishlist text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  guest santa_box.participants;
  exchange_drawn boolean;
  before_hash bytea;
  after_hash bytea;
begin
  if new_wishlist is null or char_length(new_wishlist) > 2000 then return false; end if;
  -- Serialize with the draw so edits before it are included in the initial assignment.
  select e.drawn_at is not null into exchange_drawn
  from santa_box.exchanges e join santa_box.participants p on p.exchange_id = e.id
  where p.private_token = guest_token for share of e;
  if not found then return false; end if;

  select * into guest from santa_box.participants where private_token = guest_token for update;
  if not found then return false; end if;
  if guest.wishlist = new_wishlist then return true; end if;

  update santa_box.participants set wishlist = new_wishlist where id = guest.id;

  if exchange_drawn and exists (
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

create function public.santa_claim_wishlist_email(only_email text)
returns table (id uuid, email text, private_token uuid)
language sql security invoker set search_path = '' as $$
  with candidate as (
    select q.recipient_id, giver.assignment_email, giver.private_token
    from santa_box.wishlist_update_emails q
    join santa_box.assignments a on a.recipient_id = q.recipient_id
    join santa_box.participants giver on giver.id = a.giver_id
    where q.due_at <= now() and q.latest <> q.baseline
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

create function public.santa_recheck_wishlist_email(job uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from santa_box.wishlist_update_emails q
    where q.job_id = job and q.lease_until > now()
      and q.due_at <= now() and q.claimed = q.latest
  );
$$;

create function public.santa_finish_wishlist_email(job uuid, result text)
returns void language sql security invoker set search_path = '' as $$
  update santa_box.wishlist_update_emails q set
    baseline = case when result in ('accepted', 'unknown', 'failed') then q.claimed else q.baseline end,
    due_at = case
      when q.latest = case when result in ('accepted', 'unknown', 'failed') then q.claimed else q.baseline end then null
      when result = 'queued' and q.latest = q.claimed then now() + interval '5 minutes'
      else q.due_at
    end,
    job_id = gen_random_uuid(), claimed = null, first_claimed_at = null, lease_until = null
  where q.job_id = job and q.claimed is not null
    and result in ('accepted', 'unknown', 'failed', 'queued', 'cancelled');
$$;

revoke all on function santa_box.wishlist_hash(text), public.santa_claim_wishlist_email(text),
  public.santa_recheck_wishlist_email(uuid), public.santa_finish_wishlist_email(uuid, text)
  from public, anon, authenticated;
grant execute on function santa_box.wishlist_hash(text), public.santa_claim_wishlist_email(text),
  public.santa_recheck_wishlist_email(uuid), public.santa_finish_wishlist_email(uuid, text)
  to service_role;
