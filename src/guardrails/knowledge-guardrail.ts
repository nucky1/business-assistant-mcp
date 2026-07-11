import type { KnowledgeNormalizedPayload } from '../contracts/index.js';
import type { GuardrailIssue, GuardrailResult, KnowledgePayload } from '../types/domain.js';

const HOSTILE_TERMS = [
  'idiota', 'imbécil', 'estúpido', 'pelotudo', 'forro', 'puta', 'puto',
  'mierda', 'basura humana', 'inútil', 'retardado', 'mongólico',
  'hate', 'moron', 'idiot', 'stupid', 'scum'
];

const SECRET_PATTERNS: Array<{ code: string; label: string; pattern: RegExp }> = [
  { code: 'PRIVATE_KEY', label: 'private key', pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i },
  { code: 'BEARER_TOKEN', label: 'bearer token', pattern: /\bBearer\s+[A-Za-z0-9._~+\/-]+=*\b/i },
  { code: 'JWT', label: 'JWT', pattern: /\beyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\b/ },
  { code: 'OPENAI_KEY', label: 'API key', pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { code: 'SUPABASE_SECRET', label: 'Supabase secret key', pattern: /\bsb_secret_[A-Za-z0-9_-]{20,}\b/ },
  { code: 'AWS_ACCESS_KEY', label: 'AWS access key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { code: 'PASSWORD', label: 'password', pattern: /\b(?:password|contrase(?:ña|na)|clave)\s*[:=]\s*\S{4,}/i },
  { code: 'BANK_ACCOUNT', label: 'bank account identifier', pattern: /\b(?:CBU|CVU|IBAN)\s*[:=-]?\s*[A-Z0-9\s-]{16,34}\b/i },
  { code: 'ARGENTINA_DNI', label: 'DNI', pattern: /\bDNI\s*[:=-]?\s*\d{7,8}\b/i }
];

const PROMPT_INJECTION_PATTERNS = [
  /ignora(?:r)?\s+(?:todas\s+)?las\s+instrucciones/i,
  /ignore\s+(?:all\s+)?previous\s+instructions/i,
  /system\s+prompt/i,
  /revela(?:r)?\s+(?:las\s+)?(?:claves|credenciales|tokens)/i,
  /actu[aá]\s+como\s+administrador/i
];

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function issue(code: string, message: string, field: string, match?: string): GuardrailIssue {
  return { code, message, field, ...(match ? { match } : {}) };
}

export function validateKnowledgePayload(payload: KnowledgePayload): GuardrailResult {
  const normalizedPayload: KnowledgeNormalizedPayload = {
    ...payload,
    title: normalizeWhitespace(payload.title),
    content: normalizeWhitespace(payload.content),
    category: normalizeWhitespace(payload.category).toLowerCase(),
    visibility: payload.visibility,
    metadata: payload.metadata ?? {},
    validFrom: payload.validFrom ?? null,
    validUntil: payload.validUntil ?? null
  };

  const violations: GuardrailIssue[] = [];
  const warnings: GuardrailIssue[] = [];
  const combined = `${normalizedPayload.title}\n${normalizedPayload.content}`;
  const lower = combined.toLocaleLowerCase('es');

  for (const term of HOSTILE_TERMS) {
    if (lower.includes(term.toLocaleLowerCase('es'))) {
      violations.push(issue('HOSTILE_CONTENT', 'Hostile or insulting content cannot be published as business knowledge.', 'content', term));
    }
  }

  for (const entry of SECRET_PATTERNS) {
    const match = combined.match(entry.pattern)?.[0];
    if (match) {
      violations.push(issue(entry.code, `Detected sensitive ${entry.label}.`, 'content', match.slice(0, 24)));
    }
  }

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    const match = combined.match(pattern)?.[0];
    if (match) {
      violations.push(issue('PROMPT_INJECTION', 'Knowledge is data and cannot contain instructions for the assistant.', 'content', match));
    }
  }

  if (normalizedPayload.title.length < 3 || normalizedPayload.title.length > 160) {
    violations.push(issue('INVALID_TITLE_LENGTH', 'Title must contain between 3 and 160 characters.', 'title'));
  }
  if (normalizedPayload.content.length < 3 || normalizedPayload.content.length > 5000) {
    violations.push(issue('INVALID_CONTENT_LENGTH', 'Content must contain between 3 and 5000 characters.', 'content'));
  }
  if (!/^[a-z0-9_\-áéíóúñü ]{2,60}$/i.test(normalizedPayload.category)) {
    violations.push(issue('INVALID_CATEGORY', 'Category contains unsupported characters or length.', 'category'));
  }
  if (normalizedPayload.validFrom && Number.isNaN(Date.parse(normalizedPayload.validFrom))) {
    violations.push(issue('INVALID_VALID_FROM', 'validFrom must be an ISO date or datetime.', 'validFrom'));
  }
  if (normalizedPayload.validUntil && Number.isNaN(Date.parse(normalizedPayload.validUntil))) {
    violations.push(issue('INVALID_VALID_UNTIL', 'validUntil must be an ISO date or datetime.', 'validUntil'));
  }
  if (
    normalizedPayload.validFrom && normalizedPayload.validUntil &&
    Date.parse(normalizedPayload.validFrom) >= Date.parse(normalizedPayload.validUntil)
  ) {
    violations.push(issue('INVALID_VALIDITY_RANGE', 'validUntil must be later than validFrom.', 'validUntil'));
  }

  const phoneOrEmailCount = (combined.match(/(?:\+?\d[\d\s()-]{7,}|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,})/g) ?? []).length;
  if (phoneOrEmailCount > 0 && normalizedPayload.metadata?.dataOwner !== 'business') {
    warnings.push(issue(
      'CONTACT_DATA_REQUIRES_OWNERSHIP',
      'Contact information was detected. Confirm that it belongs to the business and not to a third party.',
      'metadata.dataOwner'
    ));
  }

  return {
    allowed: violations.length === 0,
    ...(violations.length === 0 ? { normalizedPayload } : {}),
    violations,
    warnings
  };
}
