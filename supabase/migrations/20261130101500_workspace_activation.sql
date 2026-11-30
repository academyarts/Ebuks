create function public.ebuks_request_activation() returns uuid
language plpgsql security definer set search_path='' as $$
declare org uuid; ticket uuid;
begin
  select organization_id into strict org from public.organization_members where user_id=auth.uid()
    order by created_at,organization_id limit 1;
  insert into public.payment_orders(organization_id,provider,amount,currency,status,idempotency_key)
    values(org,'manual',500,'LSL','pending','workspace:'||org)
    on conflict(idempotency_key) do update set idempotency_key=excluded.idempotency_key
    returning id into ticket;
  return ticket;
end;
$$;
revoke all on function public.ebuks_request_activation() from public,anon;
grant execute on function public.ebuks_request_activation() to authenticated;

-- Operator calls after matching an incoming M500 payment to this order.
create function public.ebuks_confirm_activation(ticket uuid,payment_reference text) returns void
language plpgsql security definer set search_path='' as $$
declare org uuid;
begin
  if nullif(trim(payment_reference),'') is null then raise exception 'Payment reference required'; end if;
  update public.payment_orders set status='succeeded',provider_reference=trim(payment_reference),
    verified_at=coalesce(verified_at,now()) where id=ticket and provider='manual' and amount=500 and currency='LSL'
    and (status='pending' or (status='succeeded' and provider_reference=trim(payment_reference))) returning organization_id into strict org;
  update public.licenses set status='active',activated_at=coalesce(activated_at,now()),expires_at=null where organization_id=org;
  if not found then raise exception 'Workspace licence missing'; end if;
end;
$$;
revoke all on function public.ebuks_confirm_activation(uuid,text) from public,anon,authenticated;
grant execute on function public.ebuks_confirm_activation(uuid,text) to service_role;
