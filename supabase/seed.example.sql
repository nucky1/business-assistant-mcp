-- Replace USER_UUID with the UUID created by Supabase Auth before executing.
-- This file is intentionally not run automatically.

do $$
declare
  v_user_id uuid := '00000000-0000-0000-0000-000000000000';
  v_org_id uuid;
  v_business_id uuid;
begin
  insert into public.organizations(name, slug, created_by)
  values ('Portfolio Nico', 'portfolio-nico', v_user_id)
  returning id into v_org_id;

  insert into public.organization_members(organization_id, user_id, role, status)
  values (v_org_id, v_user_id, 'owner', 'active');

  insert into public.businesses(organization_id, name, slug, description, status, created_by)
  values (v_org_id, 'ByteFix Demo', 'bytefix-demo', 'Negocio ficticio para la demo del portfolio.', 'active', v_user_id)
  returning id into v_business_id;

  insert into public.business_assistant_settings(business_id, assistant_name)
  values (v_business_id, 'ByteFix Assistant');

  insert into public.widget_installations(business_id, name, allowed_origins)
  values (v_business_id, 'Portfolio', array['http://localhost:3000']);
end $$;
