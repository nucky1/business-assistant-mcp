import { z } from 'zod';
import {
  ChangeOperationSchema,
  GuardrailWarningSchema,
  IsoDateTimeSchema,
  KnowledgeStatusSchema,
  KnowledgeVisibilitySchema,
  MetadataSchema,
  NullableIsoDateTimeSchema,
  UuidSchema
} from './common.contract.js';

export const KnowledgePayloadSchema = z.object({
  title: z.string().min(3).max(160),
  content: z.string().min(3).max(5000),
  category: z.string().min(2).max(60),
  visibility: KnowledgeVisibilitySchema.default('public'),
  metadata: MetadataSchema.optional(),
  validFrom: NullableIsoDateTimeSchema.optional(),
  validUntil: NullableIsoDateTimeSchema.optional()
}).strict();

export const KnowledgeNormalizedPayloadSchema = z.object({
  title: z.string().min(3).max(160),
  content: z.string().min(3).max(5000),
  category: z.string().min(2).max(60),
  visibility: KnowledgeVisibilitySchema,
  metadata: MetadataSchema,
  validFrom: NullableIsoDateTimeSchema,
  validUntil: NullableIsoDateTimeSchema
}).strict();

export const KnowledgeSearchInputSchema = z.object({
  query: z.string().min(2).max(1000),
  businessId: UuidSchema.optional(),
  includeInternal: z.boolean().default(false),
  limit: z.number().int().min(1).max(20).default(5)
}).strict();

export const KnowledgeSearchResultItemSchema = z.object({
  id: UuidSchema,
  category: z.string(),
  title: z.string(),
  content: z.string(),
  visibility: KnowledgeVisibilitySchema,
  metadata: MetadataSchema,
  validFrom: NullableIsoDateTimeSchema,
  validUntil: NullableIsoDateTimeSchema,
  rank: z.number().finite().nonnegative()
}).strict();

export const KnowledgeSearchOutputSchema = z.object({
  found: z.boolean(),
  businessId: UuidSchema,
  query: z.string(),
  resultCount: z.number().int().nonnegative(),
  results: z.array(KnowledgeSearchResultItemSchema)
}).strict().superRefine((value, ctx) => {
  if (value.found !== (value.results.length > 0)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'found must match results.length > 0',
      path: ['found']
    });
  }
  if (value.resultCount !== value.results.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'resultCount must match results.length',
      path: ['resultCount']
    });
  }
});

export const KnowledgeListInputSchema = z.object({
  businessId: UuidSchema,
  status: KnowledgeStatusSchema.optional(),
  visibility: KnowledgeVisibilitySchema.optional(),
  category: z.string().max(60).optional(),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0)
}).strict();

export const KnowledgeListItemSchema = z.object({
  id: UuidSchema,
  category: z.string(),
  title: z.string(),
  content: z.string(),
  visibility: KnowledgeVisibilitySchema,
  status: KnowledgeStatusSchema,
  metadata: MetadataSchema,
  valid_from: NullableIsoDateTimeSchema,
  valid_until: NullableIsoDateTimeSchema,
  version: z.number().int().positive(),
  created_at: IsoDateTimeSchema,
  updated_at: IsoDateTimeSchema,
  deleted_at: NullableIsoDateTimeSchema
}).strict();

export const KnowledgeListOutputSchema = z.object({
  businessId: UuidSchema,
  items: z.array(KnowledgeListItemSchema)
}).strict();

export const KnowledgeConflictSchema = z.object({
  id: UuidSchema,
  title: z.string(),
  content: z.string(),
  category: z.string(),
  status: KnowledgeStatusSchema
}).strict();

export const KnowledgeTargetSnapshotSchema = z.object({
  id: UuidSchema,
  business_id: UuidSchema,
  category: z.string(),
  title: z.string(),
  content: z.string(),
  visibility: KnowledgeVisibilitySchema,
  status: KnowledgeStatusSchema,
  metadata: MetadataSchema,
  valid_from: NullableIsoDateTimeSchema,
  valid_until: NullableIsoDateTimeSchema,
  version: z.number().int().positive(),
  created_by: UuidSchema,
  updated_by: UuidSchema.nullable(),
  deleted_by: UuidSchema.nullable(),
  created_at: IsoDateTimeSchema,
  updated_at: IsoDateTimeSchema,
  deleted_at: NullableIsoDateTimeSchema
}).strict();

const PrepareChangeBaseSchema = z.object({
  businessId: UuidSchema,
  userInstruction: z.string().min(2).max(2000)
}).strict();

export const KnowledgePrepareCreateInputSchema = PrepareChangeBaseSchema.extend({
  operation: z.literal('create'),
  payload: KnowledgePayloadSchema
}).strict();

export const KnowledgePrepareUpdateInputSchema = PrepareChangeBaseSchema.extend({
  operation: z.literal('update'),
  targetId: UuidSchema,
  payload: KnowledgePayloadSchema
}).strict();

export const KnowledgePrepareDeleteInputSchema = PrepareChangeBaseSchema.extend({
  operation: z.literal('delete'),
  targetId: UuidSchema
}).strict();

export const KnowledgePrepareRestoreInputSchema = PrepareChangeBaseSchema.extend({
  operation: z.literal('restore'),
  targetId: UuidSchema
}).strict();

export const KnowledgePrepareChangeInputSchema = z.discriminatedUnion('operation', [
  KnowledgePrepareCreateInputSchema,
  KnowledgePrepareUpdateInputSchema,
  KnowledgePrepareDeleteInputSchema,
  KnowledgePrepareRestoreInputSchema
]);

const PreparePreviewBaseSchema = z.object({
  userInstruction: z.string(),
  conflicts: z.array(KnowledgeConflictSchema)
}).strict();

export const KnowledgePrepareCreatePreviewSchema = PreparePreviewBaseSchema.extend({
  item: KnowledgeNormalizedPayloadSchema
}).strict();

export const KnowledgePrepareUpdatePreviewSchema = PreparePreviewBaseSchema.extend({
  item: KnowledgeNormalizedPayloadSchema,
  targetSnapshot: KnowledgeTargetSnapshotSchema
}).strict();

export const KnowledgePrepareDeleteRestorePreviewSchema = PreparePreviewBaseSchema.extend({
  targetSnapshot: KnowledgeTargetSnapshotSchema
}).strict();

export const KnowledgePrepareChangeOutputSchema = z.object({
  status: z.literal('requires_confirmation'),
  draftId: UuidSchema,
  confirmationToken: z.string().min(20).max(200),
  expiresAt: IsoDateTimeSchema,
  operation: z.enum(['create', 'update', 'delete', 'restore']),
  preview: z.union([
    KnowledgePrepareCreatePreviewSchema,
    KnowledgePrepareUpdatePreviewSchema,
    KnowledgePrepareDeleteRestorePreviewSchema
  ]),
  warnings: z.array(GuardrailWarningSchema)
}).strict();

export const KnowledgeCommitChangeInputSchema = z.object({
  draftId: UuidSchema,
  confirmationToken: z.string().min(20).max(200)
}).strict();

export const KnowledgeCommitChangeOutputSchema = z.object({
  status: z.literal('committed'),
  draftId: UuidSchema,
  businessId: UuidSchema,
  operation: ChangeOperationSchema,
  knowledgeItemId: UuidSchema.nullable(),
  createdIds: z.array(UuidSchema)
}).strict();

export const KnowledgeCancelChangeInputSchema = z.object({
  draftId: UuidSchema
}).strict();

export const KnowledgeCancelChangeOutputSchema = z.object({
  status: z.literal('cancelled'),
  draftId: UuidSchema
}).strict();

export type KnowledgePayload = z.infer<typeof KnowledgePayloadSchema>;
export type KnowledgeNormalizedPayload = z.infer<typeof KnowledgeNormalizedPayloadSchema>;
export type KnowledgeSearchInput = z.infer<typeof KnowledgeSearchInputSchema>;
export type KnowledgeSearchOutput = z.infer<typeof KnowledgeSearchOutputSchema>;
export type KnowledgeSearchResultItem = z.infer<typeof KnowledgeSearchResultItemSchema>;
export type KnowledgeListInput = z.infer<typeof KnowledgeListInputSchema>;
export type KnowledgeListOutput = z.infer<typeof KnowledgeListOutputSchema>;
export type KnowledgeListItem = z.infer<typeof KnowledgeListItemSchema>;
export type KnowledgeConflict = z.infer<typeof KnowledgeConflictSchema>;
export type KnowledgeTargetSnapshot = z.infer<typeof KnowledgeTargetSnapshotSchema>;
export type KnowledgePrepareChangeInput = z.infer<typeof KnowledgePrepareChangeInputSchema>;
export type KnowledgePrepareChangeOutput = z.infer<typeof KnowledgePrepareChangeOutputSchema>;
export type KnowledgeCommitChangeInput = z.infer<typeof KnowledgeCommitChangeInputSchema>;
export type KnowledgeCommitChangeOutput = z.infer<typeof KnowledgeCommitChangeOutputSchema>;
export type KnowledgeCancelChangeInput = z.infer<typeof KnowledgeCancelChangeInputSchema>;
export type KnowledgeCancelChangeOutput = z.infer<typeof KnowledgeCancelChangeOutputSchema>;
