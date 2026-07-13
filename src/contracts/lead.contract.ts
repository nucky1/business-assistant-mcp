import { z } from 'zod';

const NonEmptyTrimmedString = (min: number, max: number) =>
  z.string().trim().min(min).max(max);

export const LeadIntentSchema = z.enum(['get_assistant', 'quote']);

export const LeadCreateInputSchema = z.object({
  intent: LeadIntentSchema,
  name: NonEmptyTrimmedString(2, 100),
  contact: NonEmptyTrimmedString(3, 160),
  businessName: NonEmptyTrimmedString(2, 160),
  message: z.string().trim().max(2000).optional(),
  sourcePath: z.string().trim().max(500).optional(),
  website: z.string().trim().max(0),
  formStartedAt: z.number().int().positive()
}).strict();

export const LeadCreateOutputSchema = z.object({
  ok: z.literal(true)
}).strict();

export type LeadCreateInput = z.infer<typeof LeadCreateInputSchema>;
export type LeadCreateOutput = z.infer<typeof LeadCreateOutputSchema>;
