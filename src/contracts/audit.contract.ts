import { z } from 'zod';
import { IsoDateTimeSchema, UuidSchema } from './common.contract.js';

export const AuditListInputSchema = z.object({
  businessId: UuidSchema,
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0)
}).strict();

export const AuditEventSchema = z.object({
  id: UuidSchema,
  actor_user_id: UuidSchema.nullable(),
  action: z.string(),
  entity_type: z.string(),
  entity_id: UuidSchema.nullable(),
  before_data: z.unknown().nullable(),
  after_data: z.unknown().nullable(),
  request_id: UuidSchema.nullable(),
  created_at: IsoDateTimeSchema
}).strict();

export const AuditListOutputSchema = z.object({
  businessId: UuidSchema,
  events: z.array(AuditEventSchema)
}).strict();

export type AuditListInput = z.infer<typeof AuditListInputSchema>;
export type AuditEvent = z.infer<typeof AuditEventSchema>;
export type AuditListOutput = z.infer<typeof AuditListOutputSchema>;
