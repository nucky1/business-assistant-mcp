import { env } from '../config/env.js';
import type { LeadCreateInput, LeadCreateOutput } from '../contracts/index.js';
import { AppError } from '../errors/app-error.js';
import { BusinessRepository } from '../repositories/business-repository.js';
import { LeadRepository } from '../repositories/lead-repository.js';
import type { RequestContext } from '../types/domain.js';

export class LeadService {
  private readonly businesses = new BusinessRepository();
  private readonly leads = new LeadRepository();

  async create(context: RequestContext, input: LeadCreateInput): Promise<LeadCreateOutput> {
    if (!context.widgetKey) {
      throw new AppError('INVALID_LEAD', 'Widget key is required', 400);
    }

    const elapsedMs = Date.now() - input.formStartedAt;
    if (!Number.isFinite(elapsedMs) || elapsedMs < env.LEAD_MIN_FORM_FILL_MS) {
      throw new AppError('INVALID_LEAD', 'Lead submission was completed too quickly', 400);
    }

    const target = await this.businesses.resolveLeadTarget(context.widgetKey, context.clientOrigin);
    await this.leads.create({
      organizationId: target.organizationId,
      businessId: target.businessId,
      widgetInstallationId: target.widgetInstallationId,
      lead: input,
      requestId: context.requestId
    });

    return { ok: true };
  }
}
