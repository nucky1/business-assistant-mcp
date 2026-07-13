import { supabaseAdmin } from '../db/clients.js';
import { AppError } from '../errors/app-error.js';
import type { BusinessContext } from '../types/domain.js';
import { originMatches } from '../utils/origin.js';

interface WidgetRow {
  id: string;
  business_id: string;
  allowed_origins: string[] | null;
  enabled: boolean;
}

interface BusinessRow {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  status: string;
}

interface SettingsRow {
  assistant_name: string;
  language: string;
  locale: string;
  timezone: string;
  tone: string;
  response_length: 'short' | 'medium' | 'detailed';
  use_emojis: boolean;
  unknown_answer: string;
  escalation_message: string | null;
  custom_instructions: string | null;
  onboarding_status: 'pending' | 'in_progress' | 'completed';
}

export interface WidgetResolution {
  widgetInstallationId: string;
  businessId: string;
  organizationId: string;
}

export class BusinessRepository {
  async resolveFromWidget(widgetKey: string, clientOrigin?: string): Promise<BusinessContext> {
    const widget = await this.getWidgetInstallation(widgetKey, clientOrigin, 'FORBIDDEN');
    return this.getContext(widget.business_id);
  }

  async resolveLeadTarget(widgetKey: string, clientOrigin?: string): Promise<WidgetResolution> {
    const widget = await this.getWidgetInstallation(widgetKey, clientOrigin, 'ORIGIN_NOT_ALLOWED');
    const { data: business, error: businessError } = await supabaseAdmin
      .from('businesses')
      .select('id, organization_id, status')
      .eq('id', widget.business_id)
      .maybeSingle<BusinessRow>();

    if (businessError) throw new AppError('INTERNAL_ERROR', 'Unable to load business target', 500, businessError);
    if (!business || business.status !== 'active') {
      throw new AppError('NOT_FOUND', 'Business is not active', 404);
    }

    return {
      widgetInstallationId: widget.id,
      businessId: business.id,
      organizationId: business.organization_id
    };
  }

  async getContext(businessId: string): Promise<BusinessContext> {
    const [{ data: business, error: businessError }, { data: settings, error: settingsError }] = await Promise.all([
      supabaseAdmin
        .from('businesses')
        .select('id, organization_id, name, slug, status')
        .eq('id', businessId)
        .maybeSingle<BusinessRow>(),
      supabaseAdmin
        .from('business_assistant_settings')
        .select('*')
        .eq('business_id', businessId)
        .maybeSingle<SettingsRow>()
    ]);

    if (businessError || settingsError) {
      throw new AppError('INTERNAL_ERROR', 'Unable to load business context', 500, { businessError, settingsError });
    }
    if (!business || !settings || business.status !== 'active') {
      throw new AppError('NOT_FOUND', 'Business is not active or has no assistant configuration', 404);
    }

    return {
      businessId: business.id,
      organizationId: business.organization_id,
      businessName: business.name,
      businessSlug: business.slug,
      status: business.status,
      assistantName: settings.assistant_name,
      language: settings.language,
      locale: settings.locale,
      timezone: settings.timezone,
      tone: settings.tone,
      responseLength: settings.response_length,
      useEmojis: settings.use_emojis,
      unknownAnswer: settings.unknown_answer,
      escalationMessage: settings.escalation_message,
      customInstructions: settings.custom_instructions,
      onboardingStatus: settings.onboarding_status
    };
  }

  private async getWidgetInstallation(
    widgetKey: string,
    clientOrigin: string | undefined,
    originErrorCode: 'FORBIDDEN' | 'ORIGIN_NOT_ALLOWED'
  ): Promise<WidgetRow> {
    const { data: widget, error: widgetError } = await supabaseAdmin
      .from('widget_installations')
      .select('id, business_id, allowed_origins, enabled')
      .eq('public_key', widgetKey)
      .eq('enabled', true)
      .maybeSingle<WidgetRow>();

    if (widgetError) throw new AppError('INTERNAL_ERROR', 'Unable to resolve widget', 500, widgetError);
    if (!widget) throw new AppError('NOT_FOUND', 'Widget is invalid or disabled', 404);

    const allowedOrigins = widget.allowed_origins ?? [];
    if (allowedOrigins.length > 0) {
      if (!clientOrigin || !originMatches(clientOrigin, allowedOrigins)) {
        throw new AppError(originErrorCode, 'Widget is not allowed on this origin', 403);
      }
    }

    return widget;
  }
}
