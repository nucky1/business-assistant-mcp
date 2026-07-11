-- Business Assistant MCP - multi-tenant schema
-- Apply with Supabase CLI: supabase db push

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;
create extension if not exists citext;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug citext not null unique,
  status text not null default 'active' check (status in ('active', 'suspended', 'deleted')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'editor', 'viewer')),
  status text not null default 'active' check (status in ('invited', 'active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  slug citext not null,
  description text,
  status text not null default 'draft' check (status in ('draft', 'active', 'paused', 'deleted')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, slug)
);

create table if not exists public.business_assistant_settings (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  assistant_name text not null default 'Asistente',
  language text not null default 'es',
  locale text not null default 'es-AR',
  timezone text not null default 'America/Argentina/San_Luis',
  tone text not null default 'amable, claro y profesional',
  response_length text not null default 'medium' check (response_length in ('short', 'medium', 'detailed')),
  use_emojis boolean not null default false,
  unknown_answer text not null default 'No tengo esa información cargada actualmente.',
  escalation_message text,
  custom_instructions text,
  onboarding_status text not null default 'pending' check (onboarding_status in ('pending', 'in_progress', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.widget_installations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  public_key uuid not null default gen_random_uuid() unique,
  allowed_origins text[] not null default '{}',
  theme jsonb not null default '{}'::jsonb,
  welcome_message text,
  placeholder text,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.knowledge_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  category text not null check (char_length(category) between 2 and 60),
  title text not null check (char_length(title) between 3 and 160),
  content text not null check (char_length(content) between 3 and 5000),
  visibility text not null default 'public' check (visibility in ('public', 'internal')),
  status text not null default 'active' check (status in ('draft', 'active', 'deleted')),
  metadata jsonb not null default '{}'::jsonb,
  valid_from timestamptz,
  valid_until timestamptz,
  version integer not null default 1 check (version > 0),
  search_document tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(category, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(content, '')), 'C')
  ) stored,
  created_by uuid not null references auth.users(id),
  updated_by uuid references auth.users(id),
  deleted_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (valid_until is null or valid_from is null or valid_until > valid_from)
);

create table if not exists public.knowledge_change_drafts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  requested_by uuid not null references auth.users(id),
  operation text not null check (operation in ('create', 'update', 'delete', 'restore', 'batch_create')),
  target_knowledge_item_id uuid references public.knowledge_items(id),
  proposed_payload jsonb not null,
  guardrail_result jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'committed', 'cancelled', 'expired', 'rejected')),
  confirmation_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  committed_at timestamptz
);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  business_id uuid references public.businesses(id),
  actor_user_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  request_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists organization_members_user_idx
  on public.organization_members(user_id, organization_id);
create index if not exists businesses_organization_idx
  on public.businesses(organization_id, status);
create index if not exists widget_installations_business_idx
  on public.widget_installations(business_id, enabled);
create index if not exists knowledge_items_tenant_idx
  on public.knowledge_items(business_id, status, visibility);
create index if not exists knowledge_items_search_idx
  on public.knowledge_items using gin(search_document);
create index if not exists knowledge_items_title_trgm_idx
  on public.knowledge_items
  using gin (title extensions.gin_trgm_ops);
create index if not exists knowledge_change_drafts_user_idx
  on public.knowledge_change_drafts(requested_by, status, expires_at);
create index if not exists audit_events_business_date_idx
  on public.audit_events(business_id, created_at desc);

create trigger organizations_updated_at
before update on public.organizations
for each row execute function private.set_updated_at();
create trigger organization_members_updated_at
before update on public.organization_members
for each row execute function private.set_updated_at();
create trigger businesses_updated_at
before update on public.businesses
for each row execute function private.set_updated_at();
create trigger business_assistant_settings_updated_at
before update on public.business_assistant_settings
for each row execute function private.set_updated_at();
create trigger widget_installations_updated_at
before update on public.widget_installations
for each row execute function private.set_updated_at();
create trigger knowledge_items_updated_at
before update on public.knowledge_items
for each row execute function private.set_updated_at();

create or replace function private.is_org_member(p_organization_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = p_organization_id
      and m.user_id = p_user_id
      and m.status = 'active'
  );
$$;

create or replace function private.has_org_role(
  p_organization_id uuid,
  p_roles text[],
  p_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = p_organization_id
      and m.user_id = p_user_id
      and m.status = 'active'
      and m.role = any(p_roles)
  );
$$;

create or replace function private.can_access_business(
  p_business_id uuid,
  p_roles text[],
  p_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.businesses b
    join public.organization_members m on m.organization_id = b.organization_id
    where b.id = p_business_id
      and m.user_id = p_user_id
      and m.status = 'active'
      and m.role = any(p_roles)
  );
$$;

grant usage on schema private to authenticated;
grant execute on function private.is_org_member(uuid, uuid) to authenticated;
grant execute on function private.has_org_role(uuid, text[], uuid) to authenticated;
grant execute on function private.can_access_business(uuid, text[], uuid) to authenticated;

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.businesses enable row level security;
alter table public.business_assistant_settings enable row level security;
alter table public.widget_installations enable row level security;
alter table public.knowledge_items enable row level security;
alter table public.knowledge_change_drafts enable row level security;
alter table public.audit_events enable row level security;

create policy organizations_select_members
on public.organizations for select to authenticated
using (private.is_org_member(id));

create policy organization_members_select_members
on public.organization_members for select to authenticated
using (private.is_org_member(organization_id));

create policy businesses_select_members
on public.businesses for select to authenticated
using (private.is_org_member(organization_id));

create policy settings_select_members
on public.business_assistant_settings for select to authenticated
using (private.can_access_business(business_id, array['owner','admin','editor','viewer']));

create policy widgets_select_members
on public.widget_installations for select to authenticated
using (private.can_access_business(business_id, array['owner','admin','editor','viewer']));

create policy knowledge_select_members
on public.knowledge_items for select to authenticated
using (private.can_access_business(business_id, array['owner','admin','editor','viewer']));

create policy drafts_select_owner
on public.knowledge_change_drafts for select to authenticated
using (
  requested_by = auth.uid()
  or private.can_access_business(business_id, array['owner','admin'])
);

create policy audit_select_members
on public.audit_events for select to authenticated
using (business_id is not null and private.can_access_business(business_id, array['owner','admin','editor','viewer']));

-- The MCP uses a backend secret key for mutations. Authenticated users get read access
-- required for membership validation, but no direct mutation grants on knowledge/drafts/audit.
grant select on public.organizations,
  public.organization_members,
  public.businesses,
  public.business_assistant_settings,
  public.widget_installations,
  public.knowledge_items,
  public.knowledge_change_drafts,
  public.audit_events to authenticated;

revoke insert, update, delete on public.knowledge_items from authenticated, anon;
revoke insert, update, delete on public.knowledge_change_drafts from authenticated, anon;
revoke insert, update, delete on public.audit_events from authenticated, anon;
revoke all on public.organizations,
  public.organization_members,
  public.businesses,
  public.business_assistant_settings,
  public.widget_installations,
  public.knowledge_items,
  public.knowledge_change_drafts,
  public.audit_events from anon;

create or replace function public.mcp_search_knowledge(
  p_business_id uuid,
  p_query text,
  p_limit integer default 5,
  p_include_internal boolean default false
)
returns table (
  id uuid,
  category text,
  title text,
  content text,
  visibility text,
  metadata jsonb,
  valid_from timestamptz,
  valid_until timestamptz,
  rank real
)
language sql
stable
security definer
set search_path = ''
as $$
  with query_input as (
    select websearch_to_tsquery('simple', trim(p_query)) as tsq
  )
  select
    k.id,
    k.category,
    k.title,
    k.content,
    k.visibility,
    k.metadata,
    k.valid_from,
    k.valid_until,
    greatest(
      ts_rank_cd(k.search_document, q.tsq),
      extensions.similarity(lower(k.title || ' ' || k.content), lower(p_query))
    )::real as rank
  from public.knowledge_items k
  cross join query_input q
  where k.business_id = p_business_id
    and k.status = 'active'
    and (p_include_internal or k.visibility = 'public')
    and (k.valid_from is null or k.valid_from <= now())
    and (k.valid_until is null or k.valid_until > now())
    and (
      k.search_document @@ q.tsq
      or extensions.similarity(lower(k.title || ' ' || k.content), lower(p_query)) >= 0.10
    )
  order by rank desc, k.updated_at desc
  limit greatest(1, least(coalesce(p_limit, 5), 20));
$$;

grant all on public.organizations, public.organization_members, public.businesses,
  public.business_assistant_settings, public.widget_installations, public.knowledge_items,
  public.knowledge_change_drafts, public.audit_events to service_role;

revoke all on function public.mcp_search_knowledge(uuid, text, integer, boolean) from public, anon, authenticated;
grant execute on function public.mcp_search_knowledge(uuid, text, integer, boolean) to service_role;

create or replace function public.mcp_commit_knowledge_change(
  p_draft_id uuid,
  p_confirmation_hash text,
  p_actor_user_id uuid,
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.knowledge_change_drafts%rowtype;
  v_org_id uuid;
  v_item jsonb;
  v_before jsonb;
  v_after jsonb;
  v_entity_id uuid;
  v_created_ids uuid[] := '{}';
  v_settings jsonb;
begin
  select * into d
  from public.knowledge_change_drafts
  where id = p_draft_id
  for update;

  if not found then raise exception 'draft not found'; end if;
  if d.status <> 'pending' then raise exception 'draft is not pending'; end if;
  if d.requested_by <> p_actor_user_id then raise exception 'confirmation actor does not own draft'; end if;
  if d.expires_at <= now() then
    update public.knowledge_change_drafts set status = 'expired' where id = d.id;
    raise exception 'draft expired';
  end if;
  if d.confirmation_hash <> p_confirmation_hash then raise exception 'invalid confirmation token'; end if;

  select organization_id into v_org_id from public.businesses where id = d.business_id;
  if v_org_id is null then raise exception 'business not found'; end if;

  if d.operation = 'create' then
    v_item := d.proposed_payload -> 'item';
    insert into public.knowledge_items (
      business_id, category, title, content, visibility, metadata,
      valid_from, valid_until, status, created_by, updated_by
    ) values (
      d.business_id,
      v_item ->> 'category',
      v_item ->> 'title',
      v_item ->> 'content',
      coalesce(v_item ->> 'visibility', 'public'),
      coalesce(v_item -> 'metadata', '{}'::jsonb),
      nullif(v_item ->> 'validFrom', '')::timestamptz,
      nullif(v_item ->> 'validUntil', '')::timestamptz,
      'active', p_actor_user_id, p_actor_user_id
    ) returning id into v_entity_id;
    select to_jsonb(k.*) into v_after from public.knowledge_items k where k.id = v_entity_id;

  elsif d.operation = 'update' then
    select to_jsonb(k.*) into v_before
    from public.knowledge_items k
    where k.id = d.target_knowledge_item_id and k.business_id = d.business_id
    for update;
    if v_before is null then raise exception 'target knowledge item not found'; end if;

    v_item := d.proposed_payload -> 'item';
    update public.knowledge_items k set
      category = v_item ->> 'category',
      title = v_item ->> 'title',
      content = v_item ->> 'content',
      visibility = coalesce(v_item ->> 'visibility', 'public'),
      metadata = coalesce(v_item -> 'metadata', '{}'::jsonb),
      valid_from = nullif(v_item ->> 'validFrom', '')::timestamptz,
      valid_until = nullif(v_item ->> 'validUntil', '')::timestamptz,
      updated_by = p_actor_user_id,
      version = version + 1
    where k.id = d.target_knowledge_item_id and k.business_id = d.business_id
    returning id into v_entity_id;
    select to_jsonb(k.*) into v_after from public.knowledge_items k where k.id = v_entity_id;

  elsif d.operation = 'delete' then
    select to_jsonb(k.*) into v_before
    from public.knowledge_items k
    where k.id = d.target_knowledge_item_id and k.business_id = d.business_id
    for update;
    if v_before is null then raise exception 'target knowledge item not found'; end if;

    update public.knowledge_items k set
      status = 'deleted', deleted_at = now(), deleted_by = p_actor_user_id,
      updated_by = p_actor_user_id, version = version + 1
    where k.id = d.target_knowledge_item_id and k.business_id = d.business_id
    returning id into v_entity_id;
    select to_jsonb(k.*) into v_after from public.knowledge_items k where k.id = v_entity_id;

  elsif d.operation = 'restore' then
    select to_jsonb(k.*) into v_before
    from public.knowledge_items k
    where k.id = d.target_knowledge_item_id and k.business_id = d.business_id
    for update;
    if v_before is null then raise exception 'target knowledge item not found'; end if;

    update public.knowledge_items k set
      status = 'active', deleted_at = null, deleted_by = null,
      updated_by = p_actor_user_id, version = version + 1
    where k.id = d.target_knowledge_item_id and k.business_id = d.business_id
    returning id into v_entity_id;
    select to_jsonb(k.*) into v_after from public.knowledge_items k where k.id = v_entity_id;

  elsif d.operation = 'batch_create' then
    for v_item in select value from jsonb_array_elements(d.proposed_payload -> 'items') loop
      insert into public.knowledge_items (
        business_id, category, title, content, visibility, metadata,
        valid_from, valid_until, status, created_by, updated_by
      ) values (
        d.business_id,
        v_item ->> 'category',
        v_item ->> 'title',
        v_item ->> 'content',
        coalesce(v_item ->> 'visibility', 'public'),
        coalesce(v_item -> 'metadata', '{}'::jsonb),
        nullif(v_item ->> 'validFrom', '')::timestamptz,
        nullif(v_item ->> 'validUntil', '')::timestamptz,
        'active', p_actor_user_id, p_actor_user_id
      ) returning id into v_entity_id;
      v_created_ids := array_append(v_created_ids, v_entity_id);
    end loop;

    v_settings := d.proposed_payload -> 'assistantSettings';
    update public.business_assistant_settings set
      assistant_name = coalesce(v_settings ->> 'assistantName', assistant_name),
      language = coalesce(v_settings ->> 'language', language),
      locale = coalesce(v_settings ->> 'locale', locale),
      timezone = coalesce(v_settings ->> 'timezone', timezone),
      tone = coalesce(v_settings ->> 'tone', tone),
      response_length = coalesce(v_settings ->> 'responseLength', response_length),
      use_emojis = coalesce((v_settings ->> 'useEmojis')::boolean, use_emojis),
      unknown_answer = coalesce(v_settings ->> 'unknownAnswer', unknown_answer),
      escalation_message = v_settings ->> 'escalationMessage',
      custom_instructions = v_settings ->> 'customInstructions',
      onboarding_status = 'completed'
    where business_id = d.business_id;

    v_after := jsonb_build_object('createdIds', to_jsonb(v_created_ids), 'assistantSettings', v_settings);
  else
    raise exception 'unsupported operation';
  end if;

  insert into public.audit_events (
    organization_id, business_id, actor_user_id, action,
    entity_type, entity_id, before_data, after_data, request_id
  ) values (
    v_org_id, d.business_id, p_actor_user_id,
    'knowledge.' || d.operation,
    case when d.operation = 'batch_create' then 'knowledge_batch' else 'knowledge_item' end,
    v_entity_id, v_before, v_after, p_request_id
  );

  update public.knowledge_change_drafts
  set status = 'committed', committed_at = now()
  where id = d.id;

  return jsonb_build_object(
    'draftId', d.id,
    'businessId', d.business_id,
    'operation', d.operation,
    'knowledgeItemId', v_entity_id,
    'createdIds', to_jsonb(v_created_ids)
  );
end;
$$;

revoke all on function public.mcp_commit_knowledge_change(uuid, text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.mcp_commit_knowledge_change(uuid, text, uuid, uuid) to service_role;
