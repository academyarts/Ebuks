create function public.ebuks_mpesa_order(buyer uuid, begin_payment boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare org uuid; ticket public.payment_orders; fresh boolean:=false;
begin
  select organization_id into strict org from public.organization_members where user_id=buyer order by created_at,organization_id limit 1;
  perform pg_advisory_xact_lock(hashtextextended(org::text,0));
  if exists(select 1 from public.licenses where organization_id=org and status='active' and (expires_at is null or expires_at>now())) then
    return jsonb_build_object('status','paid'); end if;
  select * into ticket from public.payment_orders where organization_id=org and provider='mpesa' and status='pending' order by created_at limit 1;
  if not found then
    if not begin_payment then return jsonb_build_object('status','ready'); end if;
    if exists(select 1 from public.payment_orders where organization_id=org and provider='mpesa' and created_at>now()-interval '1 minute') then
      raise exception 'Wait a minute before retrying'; end if;
    insert into public.payment_orders(organization_id,provider,amount,currency,idempotency_key)
      values(org,'mpesa',500,'LSL',gen_random_uuid()::text) returning * into ticket;
    fresh:=true;
  end if;
  return jsonb_build_object('status','pending','id',ticket.id,'reference',ticket.provider_reference,'fresh',fresh);
end;
$$;
create function public.ebuks_mpesa_settle(ticket uuid, reference text) returns void
language plpgsql security definer set search_path='' as $$
declare org uuid;
begin
  update public.payment_orders set status='succeeded',verified_at=coalesce(verified_at,now())
  where id=ticket and provider='mpesa' and amount=500 and currency='LSL' and provider_reference=reference
    and status in ('pending','succeeded') returning organization_id into strict org;
  update public.licenses set status='active',activated_at=coalesce(activated_at,now()),expires_at=null where organization_id=org;
  if not found then raise exception 'Missing licence'; end if;
end;
$$;
revoke all on function public.ebuks_mpesa_order(uuid,boolean),public.ebuks_mpesa_settle(uuid,text) from public,anon,authenticated;
grant execute on function public.ebuks_mpesa_order(uuid,boolean),public.ebuks_mpesa_settle(uuid,text) to service_role;
