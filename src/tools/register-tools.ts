import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  AuditListInputSchema,
  AuditListOutputSchema,
  BusinessGetContextInputSchema,
  BusinessGetContextOutputSchema,
  KnowledgeCancelChangeInputSchema,
  KnowledgeCancelChangeOutputSchema,
  KnowledgeCommitChangeInputSchema,
  KnowledgeCommitChangeOutputSchema,
  KnowledgeListInputSchema,
  KnowledgeListOutputSchema,
  KnowledgePrepareChangeInputSchema,
  KnowledgePrepareChangeOutputSchema,
  KnowledgeSearchInputSchema,
  KnowledgeSearchOutputSchema,
  OnboardingGetStatusInputSchema,
  OnboardingGetStatusOutputSchema,
  OnboardingPrepareSubmissionInputSchema,
  OnboardingPrepareSubmissionOutputSchema
} from '../contracts/index.js';
import { BusinessService } from '../services/business-service.js';
import { KnowledgeService } from '../services/knowledge-service.js';
import type { RequestContext } from '../types/domain.js';
import { errorResult, successResult } from './result.js';

export function registerTools(server: McpServer, context: RequestContext): void {
  const business = new BusinessService();
  const knowledge = new KnowledgeService();

  server.registerTool(
    'business_get_context',
    {
      title: 'Get business assistant context',
      description: 'Returns the selected business identity and public response configuration. Public calls use x-widget-key; authenticated calls may provide businessId.',
      inputSchema: BusinessGetContextInputSchema,
      outputSchema: BusinessGetContextOutputSchema
    },
    async ({ businessId }) => {
      try {
        return successResult(BusinessGetContextOutputSchema, await business.getContext(context, businessId));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'knowledge_search',
    {
      title: 'Search business knowledge',
      description: 'Generic search over active knowledge. The agent should reformulate informal questions into useful search terms. It may infer the question intent, but must not infer the business answer.',
      inputSchema: KnowledgeSearchInputSchema,
      outputSchema: KnowledgeSearchOutputSchema
    },
    async input => {
      try {
        return successResult(KnowledgeSearchOutputSchema, await knowledge.search(context, input));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'knowledge_list',
    {
      title: 'List business knowledge',
      description: 'Authenticated administrative listing used to locate existing records before update, deletion, or restore.',
      inputSchema: KnowledgeListInputSchema,
      outputSchema: KnowledgeListOutputSchema
    },
    async input => {
      try {
        return successResult(KnowledgeListOutputSchema, await knowledge.list(context, input));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'knowledge_prepare_change',
    {
      title: 'Prepare knowledge change',
      description: 'Validates and previews a generic create, update, soft-delete, or restore operation. It never changes active knowledge directly and always returns a draft requiring explicit confirmation.',
      inputSchema: KnowledgePrepareChangeInputSchema,
      outputSchema: KnowledgePrepareChangeOutputSchema
    },
    async input => {
      try {
        return successResult(KnowledgePrepareChangeOutputSchema, await knowledge.prepareChange(context, input));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'knowledge_commit_change',
    {
      title: 'Commit confirmed knowledge change',
      description: 'Commits exactly one previously prepared draft. Call only after the human explicitly confirms the displayed preview.',
      inputSchema: KnowledgeCommitChangeInputSchema,
      outputSchema: KnowledgeCommitChangeOutputSchema
    },
    async input => {
      try {
        return successResult(KnowledgeCommitChangeOutputSchema, await knowledge.commitChange(context, input));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'knowledge_cancel_change',
    {
      title: 'Cancel knowledge change',
      description: 'Cancels a pending confirmation draft without modifying business knowledge.',
      inputSchema: KnowledgeCancelChangeInputSchema,
      outputSchema: KnowledgeCancelChangeOutputSchema
    },
    async ({ draftId }) => {
      try {
        return successResult(KnowledgeCancelChangeOutputSchema, await knowledge.cancelChange(context, draftId));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'onboarding_get_status',
    {
      title: 'Get business onboarding status',
      description: 'Returns whether the business still needs the initial "Permitime conocer tu negocio" questionnaire and how many active facts are stored.',
      inputSchema: OnboardingGetStatusInputSchema,
      outputSchema: OnboardingGetStatusOutputSchema
    },
    async ({ businessId }) => {
      try {
        return successResult(OnboardingGetStatusOutputSchema, await knowledge.getOnboardingStatus(context, businessId));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'onboarding_prepare_submission',
    {
      title: 'Prepare initial business onboarding',
      description: 'Validates assistant tone/settings plus 10-50 concrete business facts and creates one atomic confirmation draft.',
      inputSchema: OnboardingPrepareSubmissionInputSchema,
      outputSchema: OnboardingPrepareSubmissionOutputSchema
    },
    async input => {
      try {
        return successResult(OnboardingPrepareSubmissionOutputSchema, await knowledge.prepareOnboarding(context, input));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    'audit_list',
    {
      title: 'List knowledge audit events',
      description: 'Authenticated read-only access to the modification history of a business.',
      inputSchema: AuditListInputSchema,
      outputSchema: AuditListOutputSchema
    },
    async input => {
      try {
        return successResult(AuditListOutputSchema, await knowledge.listAudit(context, input));
      } catch (error) {
        return errorResult(error);
      }
    }
  );
}
