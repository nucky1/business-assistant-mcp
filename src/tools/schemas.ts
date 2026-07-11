import { z } from 'zod';

export const KnowledgePayloadSchema = z.object({
  title: z.string().min(3).max(160),
  content: z.string().min(3).max(5000),
  category: z.string().min(2).max(60),
  visibility: z.enum(['public', 'internal']).default('public'),
  metadata: z.record(z.string(), z.unknown()).optional(),
  validFrom: z.string().nullable().optional(),
  validUntil: z.string().nullable().optional()
});

export const BusinessGetContextSchema = {
  businessId: z.string().uuid().optional().describe('Admin-only. Omit for public widget calls.')
};

export const KnowledgeSearchSchema = {
  query: z.string().min(2).max(1000).describe('A semantic search phrase reformulated by the agent.'),
  businessId: z.string().uuid().optional().describe('Admin-only. Omit for public widget calls.'),
  includeInternal: z.boolean().default(false).describe('Admin-only. Include internal knowledge when true.'),
  limit: z.number().int().min(1).max(20).default(5)
};

export const KnowledgeListSchema = {
  businessId: z.string().uuid(),
  status: z.enum(['draft', 'active', 'deleted']).optional(),
  visibility: z.enum(['public', 'internal']).optional(),
  category: z.string().max(60).optional(),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0)
};

export const KnowledgePrepareChangeSchema = {
  businessId: z.string().uuid(),
  operation: z.enum(['create', 'update', 'delete', 'restore']),
  targetId: z.string().uuid().optional(),
  payload: KnowledgePayloadSchema.optional(),
  userInstruction: z.string().min(2).max(2000)
};

export const KnowledgeCommitChangeSchema = {
  draftId: z.string().uuid(),
  confirmationToken: z.string().min(20).max(200)
};

export const KnowledgeCancelChangeSchema = {
  draftId: z.string().uuid()
};

export const OnboardingStatusSchema = {
  businessId: z.string().uuid()
};

export const OnboardingPrepareSchema = {
  businessId: z.string().uuid(),
  assistantSettings: z.object({
    assistantName: z.string().min(2).max(80),
    language: z.string().min(2).max(20).default('es'),
    locale: z.string().min(2).max(20).default('es-AR'),
    timezone: z.string().min(3).max(80).default('America/Argentina/San_Luis'),
    tone: z.string().min(3).max(500),
    responseLength: z.enum(['short', 'medium', 'detailed']).default('medium'),
    useEmojis: z.boolean().default(false),
    unknownAnswer: z.string().min(3).max(500),
    escalationMessage: z.string().max(500).nullable().optional(),
    customInstructions: z.string().max(2000).nullable().optional()
  }),
  facts: z.array(KnowledgePayloadSchema).min(10).max(50)
};

export const AuditListSchema = {
  businessId: z.string().uuid(),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0)
};
