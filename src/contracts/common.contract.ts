import { z } from 'zod';

export const UuidSchema = z.string().uuid();
export const IsoDateTimeSchema = z.string().datetime({ offset: true });
export const NullableIsoDateTimeSchema = IsoDateTimeSchema.nullable();
export const MetadataSchema = z.record(z.string(), z.unknown());

export const ResponseLengthSchema = z.enum(['short', 'medium', 'detailed']);
export const OnboardingStateSchema = z.enum(['pending', 'in_progress', 'completed']);
export const KnowledgeVisibilitySchema = z.enum(['public', 'internal']);
export const KnowledgeStatusSchema = z.enum(['draft', 'active', 'deleted']);
export const ChangeOperationSchema = z.enum(['create', 'update', 'delete', 'restore', 'batch_create']);

export const GuardrailWarningSchema = z.object({
  code: z.string(),
  message: z.string(),
  field: z.string().optional(),
  match: z.string().optional(),
  count: z.number().int().nonnegative().optional()
}).strict();

export const McpErrorPayloadSchema = z.object({
  ok: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().nullable()
  }).strict()
}).strict();

export type McpErrorPayload = z.infer<typeof McpErrorPayloadSchema>;
export type ChangeOperation = z.infer<typeof ChangeOperationSchema>;
