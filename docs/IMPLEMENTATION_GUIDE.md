# Guía de implementación MCP

## 1. Decisión de transporte

Se usa Streamable HTTP stateless con respuesta JSON.

Motivos:

- Vercel puede ejecutar cualquier request en una instancia distinta.
- Ningún estado depende de memoria local.
- Los drafts y la auditoría viven en Supabase.
- No se necesitan notificaciones servidor→cliente ni resumabilidad para este caso.
- Una API de agente puede abrir una conexión MCP corta por respuesta y cerrarla al finalizar.

## 2. Separación de responsabilidades

```text
Agente LLM
- interpreta lenguaje informal
- reformula búsqueda
- selecciona herramienta
- redacta según tono

MCP
- resuelve tenant
- valida usuario/rol
- busca evidencia
- aplica guardrails
- prepara y confirma cambios

Supabase
- usuarios
- membresías
- datos
- RLS
- transacción de commit
- auditoría
```

## 3. Flujo público

```text
Portfolio → /api/chat
/api/chat agrega:
  X-Internal-Service-Key
  X-Widget-Key
  X-Client-Origin
  X-Request-Id
/api/chat → MCP knowledge_search
MCP resuelve widget → business_id
MCP busca solo active + public + vigente
MCP devuelve evidencia
Agente responde o admite desconocimiento
```

## 4. Flujo administrativo

```text
Usuario inicia sesión directamente con Supabase Auth
Portfolio obtiene access_token
/api/chat reenvía Authorization: Bearer <access_token>
MCP valida token con Supabase Auth
MCP valida membresía y rol
prepare crea draft
frontend muestra preview
usuario confirma
commit ejecuta RPC transaccional
```

## 5. Variables de entorno

### `MCP_INTERNAL_SERVICE_KEY`

Secreto compartido entre la API del agente y el MCP. Debe tener al menos 32 caracteres aleatorios.

```bash
openssl rand -base64 48
```

No se configura en el browser ni con prefijo `NEXT_PUBLIC_`.

### `SUPABASE_URL`

URL del proyecto.

### `SUPABASE_PUBLISHABLE_KEY`

Se usa para validar JWT y realizar consultas bajo el contexto RLS del usuario.

### `SUPABASE_SECRET_KEY`

Se usa únicamente en el backend para resolver widgets, crear drafts y ejecutar RPC. Bypassea RLS; por eso cada operación administrativa primero valida el JWT y la membresía con el cliente user-scoped.

### Límites

```text
MCP_MAX_SEARCH_RESULTS
MCP_DRAFT_TTL_MINUTES
RATE_LIMIT_WINDOW_MS
RATE_LIMIT_MAX_REQUESTS
```

El rate limit local es best-effort. En producción el endpoint MCP no es público para el browser y exige el secreto interno; el rate limit de visitantes debe aplicarse principalmente en `/api/chat`.

## 6. Guardrails

La primera versión no gasta tokens de IA. Aplica reglas determinísticas para:

- claves privadas
- JWT
- tokens Bearer
- API keys conocidas
- contraseñas
- CBU/CVU/IBAN
- DNI
- insultos y contenido hostil básico
- prompt injection explícita
- longitudes y formatos

Los teléfonos y correos generan advertencia si `metadata.dataOwner` no vale `business`.

Esta capa puede ampliarse posteriormente mediante un adapter de moderación, pero la interfaz de `validateKnowledgePayload` no cambia.

## 7. Búsqueda

La migración usa:

- `tsvector` con configuración `simple`
- índice GIN
- similitud trigram
- filtro obligatorio por `business_id`
- `status='active'`
- visibilidad pública salvo administración
- vigencia `valid_from/valid_until`

El agente debe reformular “¿este finde atienden?” a términos recuperables como “horarios sábado domingo, cierres o excepciones del fin de semana”. El MCP no crea una herramienta por tipo de conocimiento.

## 8. Confirmaciones

`prepare` genera:

- `draftId`
- token aleatorio de 256 bits
- hash SHA-256 persistido
- expiración
- snapshot previo
- propuesta normalizada
- advertencias/conflictos

`commit` recibe el token original, lo hashea y la RPC compara el hash dentro de la transacción.

## 9. Comandos Git

```bash
cd business-assistant-mcp
git init
git add .
git commit -m "feat: initialize multi-tenant business assistant MCP"
git branch -M main

gh auth login
gh repo create nucky1/business-assistant-mcp --public --source=. --remote=origin --push
```

No subir `.env`. El `.gitignore` ya lo excluye.

## 10. Checklist antes del push

```bash
npm ci
npm run typecheck
npm test
npm run build
git status
```

Resultado esperado:

```text
TypeScript: sin errores
Tests: 3 passed o más
Build: exitoso
.env: no trackeado
node_modules: no trackeado
```
