# Contrato MCP

## Endpoint

```text
POST /mcp
Content-Type: application/json
MCP transport: Streamable HTTP
Session mode: stateless
Response mode: JSON
```

## Headers

| Header | Requerido | Uso |
|---|---:|---|
| `X-Internal-Service-Key` | Siempre | Autentica la API del agente frente al MCP. |
| `X-Request-Id` | Recomendado | Correlacion de logs y auditoria. El MCP genera uno si falta. |
| `X-Widget-Key` | Consultas publicas | Determina el negocio sin aceptar `businessId` arbitrario. |
| `X-Client-Origin` | Widget con allowlist | Dominio real donde esta embebido el widget. |
| `Authorization: Bearer <JWT>` | Administracion | JWT de Supabase Auth para validacion de membresia y rol. |

## Endpoint REST privado

`POST /leads` no es una herramienta MCP disponible para el modelo.

Es un endpoint REST server-to-server, pensado unicamente para el backend del portfolio.

Headers requeridos:

| Header | Requerido | Uso |
|---|---:|---|
| `X-Internal-Service-Key` | Si | Autentica al backend llamador. |
| `X-Widget-Key` | Si | Resuelve widget, negocio y organizacion. |
| `X-Client-Origin` | Si | Se valida contra la allowlist del widget. |

Input:

```json
{
  "intent": "get_assistant",
  "name": "Nicolas",
  "contact": "correo@example.com",
  "businessName": "ByteFix Demo",
  "message": "Quiero automatizar respuestas.",
  "sourcePath": "/trabajo/asistente-ia-negocios",
  "website": "",
  "formStartedAt": 1720000000000
}
```

Reglas:

- body estricto, sin propiedades desconocidas
- `intent`: `get_assistant` o `quote`
- `name`, `contact`, `businessName`: se validan con trim y longitud minima
- `message`: opcional, maximo 2000 caracteres
- `sourcePath`: opcional, maximo 500 caracteres
- `website`: honeypot, debe llegar vacio
- `formStartedAt`: timestamp entero positivo
- se rechazan envios demasiado rapidos
- el endpoint resuelve `organization_id`, `business_id` y `widget_installation_id` desde `X-Widget-Key`
- rate limit: 10 solicitudes cada 10 minutos por widget

Output de exito:

```json
{
  "ok": true
}
```

Errores publicos:

```json
{
  "ok": false,
  "error": {
    "code": "INVALID_LEAD",
    "message": "No pudimos registrar la solicitud."
  }
}
```

Codigos REST:

```text
400 INVALID_LEAD
401 UNAUTHORIZED
403 ORIGIN_NOT_ALLOWED
429 RATE_LIMITED
500 INTERNAL_ERROR
```

## Fuente oficial del contrato

Los contratos publicos del servidor viven en `src/contracts`.

Reglas vigentes:

1. Todos los inputs y outputs MCP se definen con Zod.
2. Todos los outputs se validan en runtime antes de responder.
3. `business_get_context` preserva el formato plano actual.
4. `knowledge_search` preserva `rank`, no `score`.
5. Las mutaciones siguen el flujo prepare -> confirmacion humana -> commit.

## Inconsistencias detectadas y preservadas por compatibilidad

El servidor ya exponia formatos mixtos. No se cambiaron silenciosamente:

- `business_get_context` usa camelCase plano.
- `knowledge_search` usa camelCase y `rank`.
- `knowledge_list` expone items con claves snake_case: `valid_from`, `created_at`, `deleted_at`, etc.
- `audit_list` expone eventos con claves snake_case: `actor_user_id`, `entity_type`, `before_data`, etc.
- `knowledge_prepare_change.preview.targetSnapshot` tambien preserva snake_case porque refleja la fila administrativa real.

El portfolio o cualquier otro cliente debe normalizar esos nombres internamente si necesita otra estructura.

## Herramientas

### `business_get_context`

| Campo | Valor |
|---|---|
| Autenticacion requerida | Publica con `X-Widget-Key`, o administrativa con JWT cuando se envia `businessId` |
| Roles permitidos | `owner`, `admin`, `editor`, `viewer` cuando se envia `businessId` |
| Errores principales | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `INVALID_INPUT`, `INTERNAL_ERROR` |

Input:

```json
{
  "businessId": "uuid opcional"
}
```

Output:

```json
{
  "businessId": "uuid",
  "organizationId": "uuid",
  "businessName": "ByteFix Demo",
  "businessSlug": "bytefix-demo",
  "status": "active",
  "assistantName": "Asistente ByteFix",
  "language": "es",
  "locale": "es-AR",
  "timezone": "America/Argentina/San_Luis",
  "tone": "cercano, claro, profesional y breve",
  "responseLength": "short",
  "useEmojis": false,
  "unknownAnswer": "No tengo esa informacion cargada actualmente.",
  "escalationMessage": null,
  "customInstructions": null,
  "onboardingStatus": "completed"
}
```

### `knowledge_search`

| Campo | Valor |
|---|---|
| Autenticacion requerida | Publica con `X-Widget-Key`, o administrativa con JWT cuando se envia `businessId` |
| Roles permitidos | `owner`, `admin`, `editor`, `viewer` cuando se envia `businessId` |
| Errores principales | `UNAUTHORIZED`, `FORBIDDEN`, `INVALID_INPUT`, `INTERNAL_ERROR` |

Input:

```json
{
  "query": "horarios del sabado",
  "businessId": "uuid opcional",
  "includeInternal": false,
  "limit": 5
}
```

Output:

```json
{
  "found": true,
  "businessId": "uuid",
  "query": "horarios del sabado",
  "resultCount": 1,
  "results": [
    {
      "id": "uuid",
      "category": "horarios",
      "title": "Horario de los sabados",
      "content": "Los sabados atendemos de 09:00 a 13:00.",
      "visibility": "public",
      "metadata": {},
      "validFrom": null,
      "validUntil": null,
      "rank": 1.42
    }
  ]
}
```

Invariantes:

- `found === (results.length > 0)`
- `resultCount === results.length`
- `rank` es numero finito y no negativo

### `knowledge_list`

| Campo | Valor |
|---|---|
| Autenticacion requerida | JWT |
| Roles permitidos | `owner`, `admin`, `editor`, `viewer` |
| Errores principales | `UNAUTHORIZED`, `FORBIDDEN`, `INVALID_INPUT`, `INTERNAL_ERROR` |

Input:

```json
{
  "businessId": "uuid",
  "status": "active",
  "visibility": "public",
  "category": "horarios",
  "limit": 20,
  "offset": 0
}
```

Output:

```json
{
  "businessId": "uuid",
  "items": [
    {
      "id": "uuid",
      "category": "horarios",
      "title": "Horario de los sabados",
      "content": "Los sabados atendemos de 09:00 a 13:00.",
      "visibility": "public",
      "status": "active",
      "metadata": {},
      "valid_from": null,
      "valid_until": null,
      "version": 2,
      "created_at": "2026-07-10T21:00:00.000Z",
      "updated_at": "2026-07-10T22:00:00.000Z",
      "deleted_at": null
    }
  ]
}
```

### `knowledge_prepare_change`

| Campo | Valor |
|---|---|
| Autenticacion requerida | JWT |
| Roles permitidos | `owner`, `admin`, `editor` |
| Errores principales | `UNAUTHORIZED`, `FORBIDDEN`, `INVALID_INPUT`, `GUARDRAIL_REJECTED`, `NOT_FOUND`, `INTERNAL_ERROR` |

Input `create`:

```json
{
  "businessId": "uuid",
  "operation": "create",
  "userInstruction": "Agrega el horario del viernes.",
  "payload": {
    "title": "Horario del viernes",
    "content": "Los viernes atendemos hasta las 20:00.",
    "category": "horarios",
    "visibility": "public",
    "metadata": {},
    "validFrom": null,
    "validUntil": null
  }
}
```

Input `update`:

```json
{
  "businessId": "uuid",
  "operation": "update",
  "targetId": "uuid",
  "userInstruction": "Actualiza el horario del sabado.",
  "payload": {
    "title": "Horario de los sabados",
    "content": "Los sabados atendemos de 09:00 a 14:00.",
    "category": "horarios",
    "visibility": "public",
    "metadata": {},
    "validFrom": null,
    "validUntil": null
  }
}
```

Input `delete` y `restore`:

```json
{
  "businessId": "uuid",
  "operation": "delete",
  "targetId": "uuid",
  "userInstruction": "Elimina esta promocion."
}
```

Output:

```json
{
  "status": "requires_confirmation",
  "draftId": "uuid",
  "confirmationToken": "token opaco",
  "expiresAt": "2026-07-11T15:00:00.000Z",
  "operation": "update",
  "preview": {
    "userInstruction": "Actualiza el horario del sabado.",
    "item": {
      "title": "Horario de los sabados",
      "content": "Los sabados atendemos de 09:00 a 14:00.",
      "category": "horarios",
      "visibility": "public",
      "metadata": {},
      "validFrom": null,
      "validUntil": null
    },
    "targetSnapshot": {
      "id": "uuid",
      "business_id": "uuid",
      "category": "horarios",
      "title": "Horario de los sabados",
      "content": "Los sabados atendemos de 09:00 a 13:00.",
      "visibility": "public",
      "status": "active",
      "metadata": {},
      "valid_from": null,
      "valid_until": null,
      "version": 2,
      "created_by": "uuid",
      "updated_by": "uuid",
      "deleted_by": null,
      "created_at": "2026-07-10T21:00:00.000Z",
      "updated_at": "2026-07-10T22:00:00.000Z",
      "deleted_at": null
    },
    "conflicts": []
  },
  "warnings": []
}
```

### `knowledge_commit_change`

| Campo | Valor |
|---|---|
| Autenticacion requerida | JWT |
| Roles permitidos | `owner`, `admin`, `editor` |
| Errores principales | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `EXPIRED`, `INTERNAL_ERROR` |

Input:

```json
{
  "draftId": "uuid",
  "confirmationToken": "token opaco"
}
```

Output real del RPC:

```json
{
  "status": "committed",
  "draftId": "uuid",
  "businessId": "uuid",
  "operation": "batch_create",
  "knowledgeItemId": null,
  "createdIds": ["uuid", "uuid"]
}
```

Notas:

- `operation` puede ser `create`, `update`, `delete`, `restore` o `batch_create`.
- En `batch_create`, `knowledgeItemId` puede ser `null`.

### `knowledge_cancel_change`

| Campo | Valor |
|---|---|
| Autenticacion requerida | JWT |
| Roles permitidos | `owner`, `admin`, `editor` |
| Errores principales | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `INTERNAL_ERROR` |

Input:

```json
{
  "draftId": "uuid"
}
```

Output:

```json
{
  "status": "cancelled",
  "draftId": "uuid"
}
```

### `onboarding_get_status`

| Campo | Valor |
|---|---|
| Autenticacion requerida | JWT |
| Roles permitidos | `owner`, `admin`, `editor`, `viewer` |
| Errores principales | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `INTERNAL_ERROR` |

Input:

```json
{
  "businessId": "uuid"
}
```

Output:

```json
{
  "businessId": "uuid",
  "status": "completed",
  "activeKnowledgeCount": 12
}
```

### `onboarding_prepare_submission`

| Campo | Valor |
|---|---|
| Autenticacion requerida | JWT |
| Roles permitidos | `owner`, `admin`, `editor` |
| Errores principales | `UNAUTHORIZED`, `FORBIDDEN`, `INVALID_INPUT`, `GUARDRAIL_REJECTED`, `INTERNAL_ERROR` |

Input:

```json
{
  "businessId": "uuid",
  "assistantSettings": {
    "assistantName": "Asistente ByteFix",
    "language": "es",
    "locale": "es-AR",
    "timezone": "America/Argentina/San_Luis",
    "tone": "cercano, claro, profesional y breve",
    "responseLength": "medium",
    "useEmojis": false,
    "unknownAnswer": "No tengo esa informacion cargada actualmente.",
    "escalationMessage": null,
    "customInstructions": null
  },
  "facts": [
    {
      "title": "Horario de los sabados",
      "content": "Los sabados atendemos de 09:00 a 13:00.",
      "category": "horarios",
      "visibility": "public",
      "metadata": {},
      "validFrom": null,
      "validUntil": null
    }
  ]
}
```

El array `facts` debe contener entre 10 y 50 elementos.

Output:

```json
{
  "status": "requires_confirmation",
  "draftId": "uuid",
  "confirmationToken": "token opaco",
  "expiresAt": "2026-07-11T15:00:00.000Z",
  "preview": {
    "assistantSettings": {
      "assistantName": "Asistente ByteFix",
      "language": "es",
      "locale": "es-AR",
      "timezone": "America/Argentina/San_Luis",
      "tone": "cercano, claro, profesional y breve",
      "responseLength": "medium",
      "useEmojis": false,
      "unknownAnswer": "No tengo esa informacion cargada actualmente.",
      "escalationMessage": null,
      "customInstructions": null
    },
    "items": []
  },
  "warnings": []
}
```

### `audit_list`

| Campo | Valor |
|---|---|
| Autenticacion requerida | JWT |
| Roles permitidos | `owner`, `admin`, `editor`, `viewer` |
| Errores principales | `UNAUTHORIZED`, `FORBIDDEN`, `INVALID_INPUT`, `INTERNAL_ERROR` |

Input:

```json
{
  "businessId": "uuid",
  "limit": 20,
  "offset": 0
}
```

Output:

```json
{
  "businessId": "uuid",
  "events": [
    {
      "id": "uuid",
      "actor_user_id": "uuid",
      "action": "knowledge.update",
      "entity_type": "knowledge_item",
      "entity_id": "uuid",
      "before_data": {},
      "after_data": {},
      "request_id": "uuid",
      "created_at": "2026-07-11T14:00:00.000Z"
    }
  ]
}
```

## Error estandar de herramienta

Respuesta MCP de error:

```json
{
  "ok": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Denied",
    "details": {
      "reason": "role"
    }
  }
}
```

Reglas:

- La respuesta MCP se devuelve con `isError: true`.
- `INTERNAL_ERROR` se sanitiza y no expone detalles internos ni errores de Supabase.
- `details` puede ser `null`.

Codigos:

```text
UNAUTHORIZED
FORBIDDEN
NOT_FOUND
INVALID_INPUT
GUARDRAIL_REJECTED
CONFLICT
EXPIRED
INTERNAL_ERROR
```
