import { z } from 'zod';
import { GuardrailWarningSchema, IsoDateTimeSchema, OnboardingStateSchema, ResponseLengthSchema, UuidSchema } from './common.contract.js';
import { KnowledgeNormalizedPayloadSchema, KnowledgePayloadSchema } from './knowledge.contract.js';

export const OnboardingGetStatusInputSchema = z.object({
  businessId: UuidSchema
}).strict();

export const OnboardingGetStatusOutputSchema = z.object({
  businessId: UuidSchema,
  status: OnboardingStateSchema,
  activeKnowledgeCount: z.number().int().nonnegative()
}).strict();

export const AssistantSettingsSchema = z.object({
  assistantName: z.string().min(2).max(80),
  language: z.string().min(2).max(20).default('es'),
  locale: z.string().min(2).max(20).default('es-AR'),
  timezone: z.string().min(3).max(80).default('America/Argentina/San_Luis'),
  tone: z.string().min(3).max(500),
  responseLength: ResponseLengthSchema.default('medium'),
  useEmojis: z.boolean().default(false),
  unknownAnswer: z.string().min(3).max(500),
  escalationMessage: z.string().max(500).nullable().optional(),
  customInstructions: z.string().max(2000).nullable().optional()
}).strict();

export const AssistantSettingsOutputSchema = z.object({
  assistantName: z.string().min(2).max(80),
  language: z.string().min(2).max(20),
  locale: z.string().min(2).max(20),
  timezone: z.string().min(3).max(80),
  tone: z.string().min(3).max(500),
  responseLength: ResponseLengthSchema,
  useEmojis: z.boolean(),
  unknownAnswer: z.string().min(3).max(500),
  escalationMessage: z.string().max(500).nullable(),
  customInstructions: z.string().max(2000).nullable()
}).strict();

export const OnboardingPrepareSubmissionInputSchema = z.object({
  businessId: UuidSchema,
  assistantSettings: AssistantSettingsSchema,
  facts: z.array(KnowledgePayloadSchema).min(10).max(50)
}).strict();

export const OnboardingPrepareSubmissionOutputSchema = z.object({
  status: z.literal('requires_confirmation'),
  draftId: UuidSchema,
  confirmationToken: z.string().min(20).max(200),
  expiresAt: IsoDateTimeSchema,
  preview: z.object({
    assistantSettings: AssistantSettingsOutputSchema,
    items: z.array(KnowledgeNormalizedPayloadSchema)
  }).strict(),
  warnings: z.array(GuardrailWarningSchema)
}).strict();

export type OnboardingGetStatusInput = z.infer<typeof OnboardingGetStatusInputSchema>;
export type OnboardingGetStatusOutput = z.infer<typeof OnboardingGetStatusOutputSchema>;
export type AssistantSettings = z.infer<typeof AssistantSettingsSchema>;
export type AssistantSettingsOutput = z.infer<typeof AssistantSettingsOutputSchema>;
export type OnboardingPrepareSubmissionInput = z.infer<typeof OnboardingPrepareSubmissionInputSchema>;
export type OnboardingPrepareSubmissionOutput = z.infer<typeof OnboardingPrepareSubmissionOutputSchema>;
