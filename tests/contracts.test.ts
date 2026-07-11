import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  AuditListOutput,
  AuditListOutputSchema,
  BusinessGetContextOutput,
  BusinessGetContextOutputSchema,
  KnowledgeCommitChangeOutput,
  KnowledgeCommitChangeOutputSchema,
  KnowledgeListOutput,
  KnowledgeListOutputSchema,
  KnowledgePrepareChangeOutput,
  KnowledgePrepareChangeOutputSchema,
  KnowledgeSearchOutput,
  KnowledgeSearchOutputSchema,
  McpErrorPayloadSchema,
  OnboardingGetStatusOutput,
  OnboardingGetStatusOutputSchema
} from '../src/contracts/index.js';
import { AppError } from '../src/errors/app-error.js';
import { registerTools } from '../src/tools/register-tools.js';
import { errorResult, successResult } from '../src/tools/result.js';
import type { RequestContext } from '../src/types/domain.js';

function readFixture<T>(filename: string): T {
  const filePath = path.join(process.cwd(), 'tests', 'fixtures', filename);
  return JSON.parse(readFileSync(filePath, 'utf8')) as T;
}

const businessGetContextFixture = readFixture<BusinessGetContextOutput>('business-get-context.json');
const knowledgeSearchFixture = readFixture<KnowledgeSearchOutput>('knowledge-search.json');
const knowledgeListFixture = readFixture<KnowledgeListOutput>('knowledge-list.json');
const knowledgePrepareChangeFixture = readFixture<KnowledgePrepareChangeOutput>('knowledge-prepare-change.json');
const knowledgeCommitChangeFixture = readFixture<KnowledgeCommitChangeOutput>('knowledge-commit-change.json');
const onboardingStatusFixture = readFixture<OnboardingGetStatusOutput>('onboarding-status.json');
const auditListFixture = readFixture<AuditListOutput>('audit-list.json');

describe('MCP contracts', () => {
  it('business_get_context accepts the current flat output', () => {
    expect(BusinessGetContextOutputSchema.parse(businessGetContextFixture)).toEqual(businessGetContextFixture);
  });

  it('rejects absence of businessId', () => {
    const { businessId: _businessId, ...invalid } = businessGetContextFixture;
    expect(() => BusinessGetContextOutputSchema.parse(invalid)).toThrow();
  });

  it('rejects absence of assistantName', () => {
    const { assistantName: _assistantName, ...invalid } = businessGetContextFixture;
    expect(() => BusinessGetContextOutputSchema.parse(invalid)).toThrow();
  });

  it('knowledge_search accepts rank', () => {
    expect(KnowledgeSearchOutputSchema.parse(knowledgeSearchFixture)).toEqual(knowledgeSearchFixture);
  });

  it('knowledge_search rejects score if rank is missing', () => {
    const invalid = {
      ...knowledgeSearchFixture,
      results: knowledgeSearchFixture.results.map(result => {
        const { rank: _rank, ...rest } = result;
        return {
          ...rest,
          score: 0.7
        };
      })
    };
    expect(() => KnowledgeSearchOutputSchema.parse(invalid)).toThrow();
  });

  it('resultCount must match results.length', () => {
    expect(() => KnowledgeSearchOutputSchema.parse({
      ...knowledgeSearchFixture,
      resultCount: 2
    })).toThrow();
  });

  it('accepts search results with null dates', () => {
    const parsed = KnowledgeSearchOutputSchema.parse(knowledgeSearchFixture);
    expect(parsed.results[0]?.validFrom).toBeNull();
    expect(parsed.results[0]?.validUntil).toBeNull();
  });

  it('knowledge_list does not use unknown[]', () => {
    const parsed = KnowledgeListOutputSchema.parse(knowledgeListFixture);
    expect(parsed.items[0]?.created_at).toBe('2026-07-10T21:00:00.000Z');
    expectTypeOf<KnowledgeListOutput['items']>().not.toEqualTypeOf<unknown[]>();
  });

  it('prepare_change validates requires_confirmation status', () => {
    expect(KnowledgePrepareChangeOutputSchema.parse(knowledgePrepareChangeFixture)).toEqual(knowledgePrepareChangeFixture);
  });

  it('commit_change validates the real PostgreSQL result shape', () => {
    expect(KnowledgeCommitChangeOutputSchema.parse(knowledgeCommitChangeFixture)).toEqual(knowledgeCommitChangeFixture);
  });

  it('onboarding status accepts only valid states', () => {
    expect(OnboardingGetStatusOutputSchema.parse(onboardingStatusFixture)).toEqual(onboardingStatusFixture);
    expect(() => OnboardingGetStatusOutputSchema.parse({
      ...onboardingStatusFixture,
      status: 'done'
    })).toThrow();
  });

  it('audit_list validates all events', () => {
    expect(AuditListOutputSchema.parse(auditListFixture)).toEqual(auditListFixture);
  });

  it('successResult rejects invalid outputs', () => {
    expect(() => successResult(BusinessGetContextOutputSchema, {
      businessId: 'invalid-uuid'
    } as never)).toThrow();
  });

  it('errorResult respects McpErrorPayloadSchema', () => {
    const result = errorResult(new AppError('FORBIDDEN', 'Denied', 403, { reason: 'role' }));
    expect(result.isError).toBe(true);
    expect(McpErrorPayloadSchema.parse(result.structuredContent)).toEqual(result.structuredContent);
  });

  it('all registered tools have input and output schema', () => {
    const calls: Array<{ name: string; config: Record<string, unknown> }> = [];
    const fakeServer: { registerTool: (name: string, config: Record<string, unknown>) => void } = {
      registerTool(name: string, config: Record<string, unknown>) {
        calls.push({ name, config });
      }
    };

    registerTools(fakeServer as never, { requestId: 'req-1' } satisfies RequestContext);

    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call.config.inputSchema, `${call.name} inputSchema`).toBeTruthy();
      expect(call.config.outputSchema, `${call.name} outputSchema`).toBeTruthy();
    }
  });
});
