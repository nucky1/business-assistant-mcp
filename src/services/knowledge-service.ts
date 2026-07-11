import { AuthService } from '../auth/auth-service.js';
import { env } from '../config/env.js';
import { AppError } from '../errors/app-error.js';
import { validateKnowledgePayload } from '../guardrails/knowledge-guardrail.js';
import { BusinessRepository } from '../repositories/business-repository.js';
import { KnowledgeRepository } from '../repositories/knowledge-repository.js';
import type {
  ChangeOperation,
  GuardrailResult,
  KnowledgePayload,
  RequestContext
} from '../types/domain.js';
import { generateConfirmationToken, hashConfirmationToken } from '../utils/security.js';

const SAFE_EMPTY_GUARDRAIL: GuardrailResult = {
  allowed: true,
  violations: [],
  warnings: []
};

export class KnowledgeService {
  private readonly auth = new AuthService();
  private readonly businesses = new BusinessRepository();
  private readonly knowledge = new KnowledgeRepository();

  private requireAuthenticated(context: RequestContext): { userId: string; accessToken: string } {
    if (!context.user || !context.authToken) {
      throw new AppError('UNAUTHORIZED', 'A valid administrator session is required', 401);
    }
    return { userId: context.user.id, accessToken: context.authToken };
  }

  async search(context: RequestContext, input: {
    query: string;
    businessId?: string;
    includeInternal?: boolean;
    limit?: number;
  }): Promise<Record<string, unknown>> {
    const limit = Math.min(input.limit ?? 5, env.MCP_MAX_SEARCH_RESULTS);
    let businessId: string;
    let includeInternal = false;

    if (input.businessId) {
      const auth = this.requireAuthenticated(context);
      await this.auth.requireBusinessRole(
        auth.accessToken,
        auth.userId,
        input.businessId,
        ['owner', 'admin', 'editor', 'viewer']
      );
      businessId = input.businessId;
      includeInternal = input.includeInternal ?? false;
    } else {
      if (!context.widgetKey) {
        throw new AppError('INVALID_INPUT', 'x-widget-key is required for public knowledge search', 400);
      }
      const business = await this.businesses.resolveFromWidget(context.widgetKey, context.clientOrigin);
      businessId = business.businessId;
    }

    const results = await this.knowledge.search({
      businessId,
      query: input.query,
      limit,
      includeInternal
    });

    return {
      found: results.length > 0,
      businessId,
      query: input.query,
      resultCount: results.length,
      results
    };
  }

  async list(context: RequestContext, input: {
    businessId: string;
    status?: 'draft' | 'active' | 'deleted';
    visibility?: 'public' | 'internal';
    category?: string;
    limit?: number;
    offset?: number;
  }): Promise<Record<string, unknown>> {
    const auth = this.requireAuthenticated(context);
    await this.auth.requireBusinessRole(
      auth.accessToken,
      auth.userId,
      input.businessId,
      ['owner', 'admin', 'editor', 'viewer']
    );

    const items = await this.knowledge.list({
      businessId: input.businessId,
      ...(input.status ? { status: input.status } : {}),
      ...(input.visibility ? { visibility: input.visibility } : {}),
      ...(input.category ? { category: input.category } : {}),
      limit: Math.min(input.limit ?? 20, 100),
      offset: input.offset ?? 0
    });

    return { businessId: input.businessId, items };
  }

  async prepareChange(context: RequestContext, input: {
    businessId: string;
    operation: Exclude<ChangeOperation, 'batch_create'>;
    targetId?: string;
    payload?: KnowledgePayload;
    userInstruction: string;
  }): Promise<Record<string, unknown>> {
    const auth = this.requireAuthenticated(context);
    await this.auth.requireBusinessRole(
      auth.accessToken,
      auth.userId,
      input.businessId,
      ['owner', 'admin', 'editor']
    );

    this.assertOperationShape(input.operation, input.targetId, input.payload);

    let targetSnapshot: Record<string, unknown> | undefined;
    if (input.targetId) {
      targetSnapshot = await this.knowledge.getItem(input.businessId, input.targetId);
    }

    let guardrailResult = SAFE_EMPTY_GUARDRAIL;
    let normalizedPayload: KnowledgePayload | undefined;
    let conflicts: unknown[] = [];

    if (input.payload) {
      guardrailResult = validateKnowledgePayload(input.payload);
      if (!guardrailResult.allowed || !guardrailResult.normalizedPayload) {
        throw new AppError(
          'GUARDRAIL_REJECTED',
          'The proposed knowledge change was rejected by guardrails',
          422,
          guardrailResult
        );
      }
      normalizedPayload = guardrailResult.normalizedPayload;
      conflicts = await this.knowledge.findPotentialConflicts(
        input.businessId,
        normalizedPayload,
        input.targetId
      );
    }

    const confirmationToken = generateConfirmationToken();
    const expiresAt = new Date(Date.now() + env.MCP_DRAFT_TTL_MINUTES * 60_000).toISOString();
    const proposedPayload: Record<string, unknown> = {
      userInstruction: input.userInstruction,
      ...(normalizedPayload ? { item: normalizedPayload } : {}),
      ...(targetSnapshot ? { targetSnapshot } : {}),
      conflicts
    };

    const draft = await this.knowledge.createDraft({
      businessId: input.businessId,
      requestedBy: auth.userId,
      operation: input.operation,
      ...(input.targetId ? { targetId: input.targetId } : {}),
      proposedPayload,
      guardrailResult,
      confirmationHash: hashConfirmationToken(confirmationToken),
      expiresAt
    });

    return {
      status: 'requires_confirmation',
      draftId: draft.id,
      confirmationToken,
      expiresAt: draft.expires_at,
      operation: input.operation,
      preview: proposedPayload,
      warnings: [...guardrailResult.warnings, ...(conflicts.length > 0 ? [{
        code: 'POTENTIAL_CONFLICT',
        message: 'Similar active knowledge exists. Review the preview before confirming.',
        count: conflicts.length
      }] : [])]
    };
  }

  async commitChange(context: RequestContext, input: {
    draftId: string;
    confirmationToken: string;
  }): Promise<Record<string, unknown>> {
    const auth = this.requireAuthenticated(context);
    const draft = await this.knowledge.getDraft(input.draftId);

    await this.auth.requireBusinessRole(
      auth.accessToken,
      auth.userId,
      draft.business_id,
      ['owner', 'admin', 'editor']
    );

    const result = await this.knowledge.commitDraft({
      draftId: input.draftId,
      confirmationHash: hashConfirmationToken(input.confirmationToken),
      actorUserId: auth.userId,
      requestId: context.requestId
    });

    return { status: 'committed', ...result };
  }

  async cancelChange(context: RequestContext, draftId: string): Promise<Record<string, unknown>> {
    const auth = this.requireAuthenticated(context);
    const draft = await this.knowledge.getDraft(draftId);
    await this.auth.requireBusinessRole(
      auth.accessToken,
      auth.userId,
      draft.business_id,
      ['owner', 'admin', 'editor']
    );
    await this.knowledge.cancelDraft(draftId, auth.userId);
    return { status: 'cancelled', draftId };
  }

  async getOnboardingStatus(context: RequestContext, businessId: string): Promise<Record<string, unknown>> {
    const auth = this.requireAuthenticated(context);
    await this.auth.requireBusinessRole(
      auth.accessToken,
      auth.userId,
      businessId,
      ['owner', 'admin', 'editor', 'viewer']
    );
    return { businessId, ...(await this.knowledge.onboardingStatus(businessId)) };
  }

  async prepareOnboarding(context: RequestContext, input: {
    businessId: string;
    assistantSettings: Record<string, unknown>;
    facts: KnowledgePayload[];
  }): Promise<Record<string, unknown>> {
    const auth = this.requireAuthenticated(context);
    await this.auth.requireBusinessRole(
      auth.accessToken,
      auth.userId,
      input.businessId,
      ['owner', 'admin', 'editor']
    );

    if (input.facts.length < 10 || input.facts.length > 50) {
      throw new AppError('INVALID_INPUT', 'Onboarding requires between 10 and 50 concrete facts', 400);
    }

    const results = input.facts.map(validateKnowledgePayload);
    const rejected = results.flatMap(result => result.violations);
    if (rejected.length > 0) {
      throw new AppError('GUARDRAIL_REJECTED', 'One or more onboarding facts were rejected', 422, { violations: rejected });
    }

    const items = results.map(result => result.normalizedPayload!);
    const warnings = results.flatMap(result => result.warnings);
    const confirmationToken = generateConfirmationToken();
    const expiresAt = new Date(Date.now() + env.MCP_DRAFT_TTL_MINUTES * 60_000).toISOString();
    const guardrailResult: GuardrailResult = { allowed: true, violations: [], warnings };
    const proposedPayload = {
      assistantSettings: input.assistantSettings,
      items
    };

    const draft = await this.knowledge.createDraft({
      businessId: input.businessId,
      requestedBy: auth.userId,
      operation: 'batch_create',
      proposedPayload,
      guardrailResult,
      confirmationHash: hashConfirmationToken(confirmationToken),
      expiresAt
    });

    return {
      status: 'requires_confirmation',
      draftId: draft.id,
      confirmationToken,
      expiresAt: draft.expires_at,
      preview: proposedPayload,
      warnings
    };
  }

  async listAudit(context: RequestContext, input: {
    businessId: string;
    limit?: number;
    offset?: number;
  }): Promise<Record<string, unknown>> {
    const auth = this.requireAuthenticated(context);
    await this.auth.requireBusinessRole(
      auth.accessToken,
      auth.userId,
      input.businessId,
      ['owner', 'admin', 'editor', 'viewer']
    );
    const events = await this.knowledge.listAudit(
      input.businessId,
      Math.min(input.limit ?? 20, 100),
      input.offset ?? 0
    );
    return { businessId: input.businessId, events };
  }

  private assertOperationShape(
    operation: Exclude<ChangeOperation, 'batch_create'>,
    targetId?: string,
    payload?: KnowledgePayload
  ): void {
    if (operation === 'create' && (!payload || targetId)) {
      throw new AppError('INVALID_INPUT', 'Create requires payload and must not include targetId', 400);
    }
    if (operation === 'update' && (!payload || !targetId)) {
      throw new AppError('INVALID_INPUT', 'Update requires targetId and payload', 400);
    }
    if ((operation === 'delete' || operation === 'restore') && (!targetId || payload)) {
      throw new AppError('INVALID_INPUT', `${operation} requires targetId and must not include payload`, 400);
    }
  }
}
