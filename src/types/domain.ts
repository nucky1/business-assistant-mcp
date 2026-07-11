import type {
  BusinessGetContextOutput,
  ChangeOperation as ContractChangeOperation,
  KnowledgeNormalizedPayload,
  KnowledgePayload as ContractKnowledgePayload
} from '../contracts/index.js';

export type OrganizationRole = 'owner' | 'admin' | 'editor' | 'viewer';
export type KnowledgeVisibility = 'public' | 'internal';
export type ChangeOperation = ContractChangeOperation;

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

export type BusinessContext = BusinessGetContextOutput;
export type KnowledgePayload = ContractKnowledgePayload;

export interface GuardrailIssue {
  code: string;
  message: string;
  field?: string;
  match?: string;
}

export interface GuardrailResult {
  allowed: boolean;
  normalizedPayload?: KnowledgeNormalizedPayload;
  violations: GuardrailIssue[];
  warnings: GuardrailIssue[];
}
