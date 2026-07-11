import { supabaseAdmin } from '../db/clients.js';
import { AppError } from '../errors/app-error.js';
import type { ChangeOperation, GuardrailResult, KnowledgePayload } from '../types/domain.js';

export interface KnowledgeSearchResult {
  id: string;
  category: string;
  title: string;
  content: string;
  visibility: 'public' | 'internal';
  metadata: Record<string, unknown>;
  validFrom: string | null;
  validUntil: string | null;
  rank: number;
}

export interface DraftRecord {
  id: string;
  business_id: string;
  requested_by: string;
  operation: ChangeOperation;
  target_knowledge_item_id: string | null;
  proposed_payload: Record<string, unknown>;
  guardrail_result: GuardrailResult;
  status: string;
  confirmation_hash: string;
  expires_at: string;
}

export class KnowledgeRepository {
  async search(params: {
    businessId: string;
    query: string;
    limit: number;
    includeInternal: boolean;
  }): Promise<KnowledgeSearchResult[]> {
    const { data, error } = await supabaseAdmin.rpc('mcp_search_knowledge', {
      p_business_id: params.businessId,
      p_query: params.query,
      p_limit: params.limit,
      p_include_internal: params.includeInternal
    });

    if (error) throw new AppError('INTERNAL_ERROR', 'Knowledge search failed', 500, error);
    return (data ?? []).map((row: Record<string, unknown>) => ({
      id: row.id as string,
      category: row.category as string,
      title: row.title as string,
      content: row.content as string,
      visibility: row.visibility as 'public' | 'internal',
      metadata: (row.metadata ?? {}) as Record<string, unknown>,
      validFrom: (row.valid_from as string | null) ?? null,
      validUntil: (row.valid_until as string | null) ?? null,
      rank: Number(row.rank ?? 0)
    }));
  }

  async list(params: {
    businessId: string;
    status?: 'draft' | 'active' | 'deleted';
    visibility?: 'public' | 'internal';
    category?: string;
    limit: number;
    offset: number;
  }): Promise<unknown[]> {
    let query = supabaseAdmin
      .from('knowledge_items')
      .select('id, category, title, content, visibility, status, metadata, valid_from, valid_until, version, created_at, updated_at, deleted_at')
      .eq('business_id', params.businessId)
      .order('updated_at', { ascending: false })
      .range(params.offset, params.offset + params.limit - 1);

    if (params.status) query = query.eq('status', params.status);
    if (params.visibility) query = query.eq('visibility', params.visibility);
    if (params.category) query = query.eq('category', params.category);

    const { data, error } = await query;
    if (error) throw new AppError('INTERNAL_ERROR', 'Unable to list knowledge', 500, error);
    return data ?? [];
  }

  async getItem(businessId: string, itemId: string): Promise<Record<string, unknown>> {
    const { data, error } = await supabaseAdmin
      .from('knowledge_items')
      .select('*')
      .eq('business_id', businessId)
      .eq('id', itemId)
      .maybeSingle();

    if (error) throw new AppError('INTERNAL_ERROR', 'Unable to load knowledge item', 500, error);
    if (!data) throw new AppError('NOT_FOUND', 'Knowledge item was not found in this business', 404);
    return data;
  }

  async findPotentialConflicts(businessId: string, payload: KnowledgePayload, excludeId?: string): Promise<unknown[]> {
    let query = supabaseAdmin
      .from('knowledge_items')
      .select('id, title, content, category, status')
      .eq('business_id', businessId)
      .eq('category', payload.category)
      .eq('status', 'active')
      .ilike('title', `%${payload.title.replaceAll('%', '')}%`)
      .limit(5);

    if (excludeId) query = query.neq('id', excludeId);
    const { data, error } = await query;
    if (error) throw new AppError('INTERNAL_ERROR', 'Unable to check knowledge conflicts', 500, error);
    return data ?? [];
  }

  async createDraft(params: {
    businessId: string;
    requestedBy: string;
    operation: ChangeOperation;
    targetId?: string;
    proposedPayload: Record<string, unknown>;
    guardrailResult: GuardrailResult;
    confirmationHash: string;
    expiresAt: string;
  }): Promise<{ id: string; expires_at: string }> {
    const { data, error } = await supabaseAdmin
      .from('knowledge_change_drafts')
      .insert({
        business_id: params.businessId,
        requested_by: params.requestedBy,
        operation: params.operation,
        target_knowledge_item_id: params.targetId ?? null,
        proposed_payload: params.proposedPayload,
        guardrail_result: params.guardrailResult,
        status: 'pending',
        confirmation_hash: params.confirmationHash,
        expires_at: params.expiresAt
      })
      .select('id, expires_at')
      .single();

    if (error) throw new AppError('INTERNAL_ERROR', 'Unable to create confirmation draft', 500, error);
    return data;
  }

  async getDraft(draftId: string): Promise<DraftRecord> {
    const { data, error } = await supabaseAdmin
      .from('knowledge_change_drafts')
      .select('*')
      .eq('id', draftId)
      .maybeSingle<DraftRecord>();

    if (error) throw new AppError('INTERNAL_ERROR', 'Unable to load confirmation draft', 500, error);
    if (!data) throw new AppError('NOT_FOUND', 'Confirmation draft was not found', 404);
    return data;
  }

  async cancelDraft(draftId: string, userId: string): Promise<void> {
    const { data, error } = await supabaseAdmin
      .from('knowledge_change_drafts')
      .update({ status: 'cancelled' })
      .eq('id', draftId)
      .eq('requested_by', userId)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();

    if (error) throw new AppError('INTERNAL_ERROR', 'Unable to cancel confirmation draft', 500, error);
    if (!data) throw new AppError('CONFLICT', 'Draft cannot be cancelled in its current state', 409);
  }

  async commitDraft(params: {
    draftId: string;
    confirmationHash: string;
    actorUserId: string;
    requestId: string;
  }): Promise<Record<string, unknown>> {
    const { data, error } = await supabaseAdmin.rpc('mcp_commit_knowledge_change', {
      p_draft_id: params.draftId,
      p_confirmation_hash: params.confirmationHash,
      p_actor_user_id: params.actorUserId,
      p_request_id: params.requestId
    });

    if (error) {
      const message = error.message ?? 'Unable to commit knowledge change';
      if (message.includes('expired')) throw new AppError('EXPIRED', message, 409, error);
      if (message.includes('confirmation')) throw new AppError('FORBIDDEN', message, 403, error);
      throw new AppError('CONFLICT', message, 409, error);
    }

    return (data ?? {}) as Record<string, unknown>;
  }

  async onboardingStatus(businessId: string): Promise<{ status: string; activeKnowledgeCount: number }> {
    const [{ count, error: countError }, { data: settings, error: settingsError }] = await Promise.all([
      supabaseAdmin
        .from('knowledge_items')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', businessId)
        .eq('status', 'active'),
      supabaseAdmin
        .from('business_assistant_settings')
        .select('onboarding_status')
        .eq('business_id', businessId)
        .single()
    ]);

    if (countError || settingsError) {
      throw new AppError('INTERNAL_ERROR', 'Unable to read onboarding status', 500, { countError, settingsError });
    }

    return { status: settings.onboarding_status as string, activeKnowledgeCount: count ?? 0 };
  }

  async listAudit(businessId: string, limit: number, offset: number): Promise<unknown[]> {
    const { data, error } = await supabaseAdmin
      .from('audit_events')
      .select('id, actor_user_id, action, entity_type, entity_id, before_data, after_data, request_id, created_at')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw new AppError('INTERNAL_ERROR', 'Unable to list audit events', 500, error);
    return data ?? [];
  }
}
