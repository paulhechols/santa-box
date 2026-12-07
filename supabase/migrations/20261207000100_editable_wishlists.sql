create function public.santa_own_wishlist(guest_token uuid)
returns table (exchange_name text, wishlist text)
language sql stable security invoker set search_path = '' as $$
  select e.name, p.wishlist
  from santa_box.participants p
  join santa_box.exchanges e on e.id = p.exchange_id
  where p.private_token = guest_token;
$$;

create function public.santa_edit_wishlist(guest_token uuid, new_wishlist text)
returns boolean language sql security invoker set search_path = '' as $$
  with changed as (
    update santa_box.participants set wishlist = new_wishlist
    where private_token = guest_token and char_length(new_wishlist) <= 2000
    returning id
  )
  select exists (select from changed);
$$;

revoke all on function public.santa_own_wishlist(uuid), public.santa_edit_wishlist(uuid, text)
  from public, anon, authenticated;
grant execute on function public.santa_own_wishlist(uuid), public.santa_edit_wishlist(uuid, text)
  to service_role;
