create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  widget_installation_id uuid not null references public.widget_installations(id) on delete cascade,
  intent text not null check (intent in ('get_assistant', 'quote')),
  name text not null check (char_length(name) between 2 and 100),
  contact text not null check (char_length(contact) between 3 and 160),
  business_name text not null check (char_length(business_name) between 2 and 160),
  message text check (message is null or char_length(message) <= 2000),
  source_path text check (source_path is null or char_length(source_path) <= 500),
  status text not null default 'new' check (status in ('new', 'contacted', 'qualified', 'closed', 'spam')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists leads_organization_idx
  on public.leads(organization_id);

create index if not exists leads_business_idx
  on public.leads(business_id);

create index if not exists leads_status_idx
  on public.leads(status);

create index if not exists leads_created_at_desc_idx
  on public.leads(created_at desc);

create index if not exists leads_widget_installation_idx
  on public.leads(widget_installation_id);

create trigger leads_updated_at
before update on public.leads
for each row execute function private.set_updated_at();

alter table public.leads enable row level security;

grant all on public.leads to service_role;
revoke all on public.leads from anon, authenticated;
