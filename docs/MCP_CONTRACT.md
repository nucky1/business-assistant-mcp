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
| `X-Request-Id` | Recomendado | Correlación de logs y auditoría. El MCP genera uno si falta. |
| `X-Widget-Key` | Consultas públicas | Determina el negocio sin aceptar `businessId` del visitante. |
| `X-Client-Origin` | Widget con allowlist | Dominio real donde está incrustado el widget. |
| `Authorization: Bearer <JWT>` | Administración | JWT de sesión emitido por Supabase Auth. |

## Principios del contrato

1. El agente puede inferir la intención, no la respuesta del negocio.
2. Toda respuesta factual debe originarse en `knowledge_search`.
3. Las mutaciones son siempre prepare → confirmación humana → commit.
4. El `confirmationToken` nunca se inventa ni se vuelve a generar desde el agente.
5. Un resultado `isError=true` nunca debe presentarse como operación exitosa.
6. Las herramientas públicas no aceptan un tenant arbitrario: usan `X-Widget-Key`.
7. Las herramientas administrativas aceptan `businessId`, pero el servidor valida membresía y rol.

---

## 1. `business_get_context`

Obtiene identidad y configuración conversacional.

### Input

```json
{
  "businessId": "uuid opcional; solo administración"
}
```

En modo público se omite `businessId` y se envía `X-Widget-Key`.

### Output

```json
{
  "businessId": "uuid",
  "organizationId": "uuid",
  "businessName": "ByteFix Demo",
  "businessSlug": "bytefix-demo",
  "status": "active",
  "assistantName": "ByteFix Assistant",
  "language": "es",
  "locale": "es-AR",
  "timezone": "America/Argentina/San_Luis",
  "tone": "técnico, cercano y breve",
  "responseLength": "short",
  "useEmojis": false,
  "unknownAnswer": "No tengo esa información cargada actualmente.",
  "escalationMessage": null,
  "customInstructions": null,
  "onboardingStatus": "completed"
}
```

---

## 2. `knowledge_search`

Búsqueda genérica. No existen herramientas particulares para horarios, precios o políticas.

### Input público

```json
{
  "query": "horarios de atención del sábado y domingo",
  "limit": 5
}
```

### Input administrativo

```json
{
  "businessId": "uuid",
  "query": "información sobre horarios del fin de semana",
  "includeInternal": true,
  "limit": 8
}
```

### Output

```json
{
  "found": true,
  "businessId": "uuid",
  "query": "horarios de atención del sábado y domingo",
  "resultCount": 2,
  "results": [
    {
      "id": "uuid",
      "category": "horarios",
      "title": "Horario de los sábados",
      "content": "Los sábados atendemos de 09:00 a 13:00.",
      "visibility": "public",
      "metadata": { "day": "saturday" },
      "validFrom": null,
      "validUntil": null,
      "rank": 0.76
    }
  ]
}
```

Si `found=false`, el agente debe usar el mensaje `unknownAnswer` del negocio y no completar la respuesta con conocimiento general.

---

## 3. `knowledge_list`

Lista administrativa para encontrar IDs antes de editar, eliminar o restaurar.

### Input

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

Roles: `owner`, `admin`, `editor`, `viewer`.

---

## 4. `knowledge_prepare_change`

Prepara una mutación sin aplicarla.

### Crear

```json
{
  "businessId": "uuid",
  "operation": "create",
  "userInstruction": "Agregá que los viernes cerramos a las 20.",
  "payload": {
    "title": "Horario de los viernes",
    "content": "Los viernes atendemos hasta las 20:00.",
    "category": "horarios",
    "visibility": "public",
    "metadata": { "day": "friday" },
    "validFrom": null,
    "validUntil": null
  }
}
```

### Actualizar

```json
{
  "businessId": "uuid",
  "operation": "update",
  "targetId": "uuid del conocimiento existente",
  "userInstruction": "Ahora los sábados cerramos a las 14.",
  "payload": {
    "title": "Horario de los sábados",
    "content": "Los sábados atendemos de 09:00 a 14:00.",
    "category": "horarios",
    "visibility": "public",
    "metadata": { "day": "saturday" }
  }
}
```

### Borrado lógico

```json
{
  "businessId": "uuid",
  "operation": "delete",
  "targetId": "uuid",
  "userInstruction": "Eliminá esta promoción porque ya no está vigente."
}
```

### Restaurar

```json
{
  "businessId": "uuid",
  "operation": "restore",
  "targetId": "uuid",
  "userInstruction": "Restaurá la política eliminada."
}
```

### Output

```json
{
  "status": "requires_confirmation",
  "draftId": "uuid",
  "confirmationToken": "token opaco de un solo uso",
  "expiresAt": "2026-07-10T23:30:00.000Z",
  "operation": "update",
  "preview": {
    "userInstruction": "Ahora los sábados cerramos a las 14.",
    "item": {},
    "targetSnapshot": {},
    "conflicts": []
  },
  "warnings": []
}
```

Roles: `owner`, `admin`, `editor`.

El frontend debe mostrar `preview` y asociar los botones Confirmar/Cancelar a ese `draftId` y `confirmationToken`.

---

## 5. `knowledge_commit_change`

### Input

```json
{
  "draftId": "uuid",
  "confirmationToken": "token devuelto por prepare"
}
```

### Output

```json
{
  "status": "committed",
  "draftId": "uuid",
  "businessId": "uuid",
  "operation": "update",
  "knowledgeItemId": "uuid",
  "createdIds": []
}
```

El servidor vuelve a validar usuario, rol, propietario del draft, expiración, token y tenant.

---

## 6. `knowledge_cancel_change`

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

---

## 7. `onboarding_get_status`

```json
{
  "businessId": "uuid"
}
```

```json
{
  "businessId": "uuid",
  "status": "pending",
  "activeKnowledgeCount": 0
}
```

El agente inicia “Permitirme conocer tu negocio” cuando no existe conocimiento activo o el estado no es `completed`.

---

## 8. `onboarding_prepare_submission`

Prepara en un único draft la configuración del tono y entre 10 y 50 datos concretos.

### Input abreviado

```json
{
  "businessId": "uuid",
  "assistantSettings": {
    "assistantName": "ByteFix Assistant",
    "language": "es",
    "locale": "es-AR",
    "timezone": "America/Argentina/San_Luis",
    "tone": "técnico, amable y breve",
    "responseLength": "short",
    "useEmojis": false,
    "unknownAnswer": "No tengo esa información cargada actualmente.",
    "escalationMessage": "Escribinos por WhatsApp para confirmarlo.",
    "customInstructions": null
  },
  "facts": [
    {
      "title": "Horario de lunes a viernes",
      "content": "Atendemos de 09:00 a 18:00.",
      "category": "horarios",
      "visibility": "public",
      "metadata": {}
    }
  ]
}
```

El array real debe contener al menos 10 elementos. El commit crea todos los datos y marca onboarding como `completed` de forma atómica.

---

## 9. `audit_list`

```json
{
  "businessId": "uuid",
  "limit": 20,
  "offset": 0
}
```

Devuelve actor, acción, snapshot anterior, snapshot posterior, `requestId` y fecha.

---

## Error estándar de herramienta

```json
{
  "ok": false,
  "error": {
    "code": "GUARDRAIL_REJECTED",
    "message": "The proposed knowledge change was rejected by guardrails",
    "details": {
      "violations": [],
      "warnings": []
    }
  }
}
```

Códigos posibles:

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
