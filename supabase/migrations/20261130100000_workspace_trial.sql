-- Preserve trial end dates already issued and existing paid licences.
alter table public.licenses alter column trial_ends_at set default now() + interval '24 hours';
create or replace function public.initialize_organization() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.organization_members(organization_id,user_id,role) values(new.id,new.created_by,'owner');
  insert into public.brand_profiles(organization_id,settings)
    values(new.id,jsonb_build_object('name',new.name,'tag','','addr',''));
  insert into public.licenses(organization_id,status,trial_started_at,trial_ends_at,one_time_fee,currency)
    values(new.id,'trial',now(),now()+interval '24 hours',500,'LSL');
  return new;
end;
$$;

create table public.workspace_books (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  revision bigint not null default 0,
  books jsonb not null
);
alter table public.workspace_books enable row level security;
revoke all on public.workspace_books from public,anon,authenticated;

create function public.ebuks_open_workspace() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  org public.organizations;
  lic public.licenses;
  snapshot public.workspace_books;
  business text;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select coalesce(nullif(trim(raw_user_meta_data->>'business_name'),''),'My Business') into business
    from auth.users where id=uid and email_confirmed_at is not null;
  if business is null then raise exception 'Confirm your email first'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select o.* into org from public.organizations o join public.organization_members m on m.organization_id=o.id
    where m.user_id=uid order by m.created_at,o.id limit 1;
  if org.id is null then
    insert into public.organizations(name,created_by) values(left(business,160),uid) returning * into org;
  end if;
  select * into strict lic from public.licenses where organization_id=org.id;
  select * into snapshot from public.workspace_books where organization_id=org.id;
  if not found then
    insert into public.workspace_books(organization_id,books) values(org.id,jsonb_build_object(
      'set',(select settings from public.brand_profiles where organization_id=org.id),
      'docs',(select coalesce(jsonb_object_agg(document_type,entries),'{}') from
        (select document_type,jsonb_agg(payload order by created_at,id) entries from public.documents
          where organization_id=org.id and deleted_at is null group by document_type) d),
      'clients',(select coalesce(jsonb_agg(payload order by created_at,id),'[]') from public.clients where organization_id=org.id and deleted_at is null),
      'products',(select coalesce(jsonb_agg(payload order by created_at,id),'[]') from public.products where organization_id=org.id and deleted_at is null),
      'expenses',(select coalesce(jsonb_agg(payload order by created_at,id),'[]') from public.expenses where organization_id=org.id and deleted_at is null)
    )) on conflict do nothing;
    select * into strict snapshot from public.workspace_books where organization_id=org.id;
  end if;
  return jsonb_build_object('id',org.id,'name',org.name,'books',snapshot.books,'revision',snapshot.revision,
    'paid',lic.status='active' and (lic.expires_at is null or lic.expires_at>now()),
    'expires',case when lic.status='trial' then lic.trial_ends_at else coalesce(least(lic.trial_ends_at,now()),now()) end);
end;
$$;

create function public.ebuks_save_books(expected_revision bigint,new_books jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
  next_revision bigint;
begin
  select organization_id into org from public.organization_members where user_id=auth.uid()
    order by created_at,organization_id limit 1;
  if not exists(select 1 from public.licenses where organization_id=org and
    ((status='active' and (expires_at is null or expires_at>now())) or (status='trial' and trial_ends_at>now())))
    then raise exception 'Activate your workspace to sync changes.'; end if;
  if jsonb_typeof(new_books->'docs') is distinct from 'object' or jsonb_typeof(new_books->'set') is distinct from 'object'
    then raise exception 'Invalid workspace books'; end if;
  update public.workspace_books set books=new_books, revision=revision+1
    where organization_id=org and revision=expected_revision returning revision into next_revision;
  if not found then raise exception 'Another device saved changes. Download a backup in Settings before reconciling your copies.'; end if;
  return jsonb_build_object('books',new_books,'revision',next_revision);
end;
$$;
revoke all on function public.ebuks_open_workspace(),public.ebuks_save_books(bigint,jsonb) from public,anon;
grant execute on function public.ebuks_open_workspace(),public.ebuks_save_books(bigint,jsonb) to authenticated;
