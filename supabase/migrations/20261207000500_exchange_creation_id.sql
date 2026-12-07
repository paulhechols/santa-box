create function public.santa_create_with_id(owner uuid, exchange_name text) returns uuid
language sql security invoker set search_path = '' as $$
  insert into santa_box.exchanges (owner_id, name)
  values (owner, exchange_name)
  returning id;
$$;

revoke all on function public.santa_create_with_id(uuid, text) from public, anon, authenticated;
grant execute on function public.santa_create_with_id(uuid, text) to service_role;
