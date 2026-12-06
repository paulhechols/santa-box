create function public.santa_rename_exchange(owner uuid, exchange uuid, exchange_name text)
returns boolean language sql security invoker set search_path = '' as $$
  with renamed as (
    update santa_box.exchanges e
    set name = pg_catalog.btrim(exchange_name)
    where e.id = exchange and e.owner_id = owner
      and pg_catalog.char_length(pg_catalog.btrim(exchange_name)) between 1 and 100
    returning e.id
  )
  select exists(select 1 from renamed);
$$;

revoke all on function public.santa_rename_exchange(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.santa_rename_exchange(uuid, uuid, text) to service_role;
