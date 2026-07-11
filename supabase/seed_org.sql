do $$
declare
  v_user_id uuid := '2c56eb99-6fe2-47b4-84ff-96f78402bb9d';
  v_org_id uuid;
  v_business_id uuid;
  v_widget_id uuid;
begin
  if not exists (
    select 1
    from auth.users
    where id = v_user_id
  ) then
    raise exception 'El usuario owner no existe en auth.users';
  end if;

  -- Organización
  insert into public.organizations (
    name,
    slug,
    status,
    created_by
  )
  values (
    'Portfolio Nico',
    'portfolio-nico',
    'active',
    v_user_id
  )
  on conflict (slug)
  do update set
    name = excluded.name,
    status = 'active'
  returning id into v_org_id;

  -- Membresía owner
  insert into public.organization_members (
    organization_id,
    user_id,
    role,
    status
  )
  values (
    v_org_id,
    v_user_id,
    'owner',
    'active'
  )
  on conflict (organization_id, user_id)
  do update set
    role = 'owner',
    status = 'active';

  -- Negocio demo
  insert into public.businesses (
    organization_id,
    name,
    slug,
    description,
    status,
    created_by
  )
  values (
    v_org_id,
    'ByteFix Demo',
    'bytefix-demo',
    'Negocio ficticio de soporte y reparación tecnológica para la demo del portfolio.',
    'active',
    v_user_id
  )
  on conflict (organization_id, slug)
  do update set
    name = excluded.name,
    description = excluded.description,
    status = 'active'
  returning id into v_business_id;

  -- Configuración del asistente
  insert into public.business_assistant_settings (
    business_id,
    assistant_name,
    language,
    locale,
    timezone,
    tone,
    response_length,
    use_emojis,
    unknown_answer,
    escalation_message,
    custom_instructions,
    onboarding_status
  )
  values (
    v_business_id,
    'Asistente ByteFix',
    'es',
    'es-AR',
    'America/Argentina/San_Luis',
    'cercano, claro, profesional y breve',
    'short',
    false,
    'No tengo esa información cargada actualmente.',
    'Para confirmar esa información, comunicate directamente con ByteFix.',
    'Responder únicamente con información validada del negocio.',
    'completed'
  )
  on conflict (business_id)
  do update set
    assistant_name = excluded.assistant_name,
    language = excluded.language,
    locale = excluded.locale,
    timezone = excluded.timezone,
    tone = excluded.tone,
    response_length = excluded.response_length,
    use_emojis = excluded.use_emojis,
    unknown_answer = excluded.unknown_answer,
    escalation_message = excluded.escalation_message,
    custom_instructions = excluded.custom_instructions,
    onboarding_status = excluded.onboarding_status;

  -- Widget público
  select id
  into v_widget_id
  from public.widget_installations
  where business_id = v_business_id
    and name = 'Portfolio'
  limit 1;

  if v_widget_id is null then
    insert into public.widget_installations (
      business_id,
      name,
      allowed_origins,
      welcome_message,
      placeholder,
      enabled
    )
    values (
      v_business_id,
      'Portfolio',
      array['http://localhost:3000'],
      'Hola, soy el asistente de ByteFix. ¿En qué puedo ayudarte?',
      'Preguntá por horarios, servicios o precios...',
      true
    )
    returning id into v_widget_id;
  else
    update public.widget_installations
    set
      allowed_origins = array['http://localhost:3000'],
      welcome_message = 'Hola, soy el asistente de ByteFix. ¿En qué puedo ayudarte?',
      placeholder = 'Preguntá por horarios, servicios o precios...',
      enabled = true
    where id = v_widget_id;
  end if;

  -- Conocimiento inicial
  insert into public.knowledge_items (
    business_id,
    category,
    title,
    content,
    visibility,
    status,
    metadata,
    created_by
  )
  select
    v_business_id,
    fact.category,
    fact.title,
    fact.content,
    'public',
    'active',
    fact.metadata,
    v_user_id
  from (
    values
      (
        'horarios',
        'Horario de lunes a viernes',
        'Atendemos de lunes a viernes de 09:00 a 18:00.',
        '{"days":["monday","tuesday","wednesday","thursday","friday"]}'::jsonb
      ),
      (
        'horarios',
        'Horario de los sábados',
        'Los sábados atendemos de 09:00 a 13:00.',
        '{"day":"saturday"}'::jsonb
      ),
      (
        'horarios',
        'Horario de los domingos',
        'Los domingos permanecemos cerrados.',
        '{"day":"sunday"}'::jsonb
      ),
      (
        'servicios',
        'Reparación de computadoras',
        'Realizamos diagnóstico y reparación de computadoras de escritorio.',
        '{}'::jsonb
      ),
      (
        'servicios',
        'Reparación de notebooks',
        'Realizamos diagnóstico, mantenimiento y reparación de notebooks.',
        '{}'::jsonb
      ),
      (
        'precios',
        'Precio del diagnóstico',
        'El diagnóstico técnico tiene un valor de $15.000.',
        '{"currency":"ARS"}'::jsonb
      ),
      (
        'tiempos',
        'Demora del diagnóstico',
        'El diagnóstico demora normalmente entre 24 y 48 horas hábiles.',
        '{}'::jsonb
      ),
      (
        'pagos',
        'Medios de pago',
        'Aceptamos efectivo, transferencia bancaria y tarjetas de débito.',
        '{}'::jsonb
      ),
      (
        'garantias',
        'Garantía de reparación',
        'Las reparaciones tienen una garantía de 30 días sobre el trabajo realizado.',
        '{}'::jsonb
      ),
      (
        'ubicacion',
        'Zona de atención',
        'ByteFix atiende en la ciudad de San Luis, Argentina.',
        '{}'::jsonb
      )
  ) as fact(category, title, content, metadata)
  where not exists (
    select 1
    from public.knowledge_items existing
    where existing.business_id = v_business_id
      and existing.title = fact.title
  );
end $$;