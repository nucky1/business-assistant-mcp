export type OrganizationRole = 'owner' | 'admin' | 'editor' | 'viewer';
export type KnowledgeVisibility = 'public' | 'internal';
export type ChangeOperation = 'create' | 'update' | 'delete' | 'restore' | 'batch_create';

export interface AuthenticatedUser {
  id: string;
  email?: string;
}

export interface RequestContext {
  requestId: string;
  widgetKey?: string;
  clientOrigin?: string;
  authToken?: string;
  user?: AuthenticatedUser;
}

export interface BusinessContext {
  businessId: string;
  organizationId: string;
  businessName: string;
  businessSlug: string;
  status: string;
  assistantName: string;
  language: string;
  locale: string;
  timezone: string;
  tone: string;
  responseLength: 'short' | 'medium' | 'detailed';
  useEmojis: boolean;
  unknownAnswer: string;
  escalationMessage: string | null;
  customInstructions: string | null;
  onboardingStatus: 'pending' | 'in_progress' | 'completed';
}

export interface KnowledgePayload {
  title: string;
  content: string;
  category: string;
  visibility: KnowledgeVisibility;
  metadata?: Record<string, unknown>;
  validFrom?: string | null;
  validUntil?: string | null;
}

export interface GuardrailIssue {
  code: string;
  message: string;
  field?: string;
  match?: string;
}

export interface GuardrailResult {
  allowed: boolean;
  normalizedPayload?: KnowledgePayload;
  violations: GuardrailIssue[];
  warnings: GuardrailIssue[];
}
