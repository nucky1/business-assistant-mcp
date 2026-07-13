import { supabaseAdmin } from '../db/clients.js';
import { AppError } from '../errors/app-error.js';
import type { LeadCreateInput } from '../contracts/index.js';

interface LeadInsertRow {
  id: string;
}

export interface LeadInsertPayload {
  organizationId: string;
  businessId: string;
  widgetInstallationId: string;
  lead: LeadCreateInput;
  requestId: string;
}

export class LeadRepository {
  async create(params: LeadInsertPayload): Promise<LeadInsertRow> {
    const { data, error } = await supabaseAdmin
      .from('leads')
      .insert({
        organization_id: params.organizationId,
        business_id: params.businessId,
        widget_installation_id: params.widgetInstallationId,
        intent: params.lead.intent,
        name: params.lead.name.trim(),
        contact: params.lead.contact.trim(),
        business_name: params.lead.businessName.trim(),
        message: params.lead.message?.trim() || null,
        source_path: params.lead.sourcePath?.trim() || null,
        status: 'new',
        metadata: {
          requestId: params.requestId,
          formStartedAt: params.lead.formStartedAt
        }
      })
      .select('id')
      .single<LeadInsertRow>();

    if (error || !data) {
      throw new AppError('INTERNAL_ERROR', 'Unable to store lead', 500, error);
    }

    return data;
  }
}
