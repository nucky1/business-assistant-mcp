import { z } from 'zod';
import {
  OnboardingStateSchema,
  ResponseLengthSchema,
  UuidSchema
} from './common.contract.js';

export const BusinessGetContextInputSchema = z.object({
  businessId: UuidSchema.optional()
}).strict();

export const BusinessGetContextOutputSchema = z.object({
  businessId: UuidSchema,
  organizationId: UuidSchema,
  businessName: z.string(),
  businessSlug: z.string(),
  status: z.string(),
  assistantName: z.string(),
  language: z.string(),
  locale: z.string(),
  timezone: z.string(),
  tone: z.string(),
  responseLength: ResponseLengthSchema,
  useEmojis: z.boolean(),
  unknownAnswer: z.string(),
  escalationMessage: z.string().nullable(),
  customInstructions: z.string().nullable(),
  onboardingStatus: OnboardingStateSchema
}).strict();

export type BusinessGetContextInput = z.infer<typeof BusinessGetContextInputSchema>;
export type BusinessGetContextOutput = z.infer<typeof BusinessGetContextOutputSchema>;
