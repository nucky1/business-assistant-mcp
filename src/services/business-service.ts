import { AuthService } from '../auth/auth-service.js';
import type { BusinessGetContextOutput } from '../contracts/index.js';
import { AppError } from '../errors/app-error.js';
import { BusinessRepository } from '../repositories/business-repository.js';
import type { RequestContext } from '../types/domain.js';

export class BusinessService {
  private readonly auth = new AuthService();
  private readonly businesses = new BusinessRepository();

  async getContext(context: RequestContext, businessId?: string): Promise<BusinessGetContextOutput> {
    if (businessId) {
      if (!context.user || !context.authToken) {
        throw new AppError('UNAUTHORIZED', 'Authentication is required when businessId is provided', 401);
      }
      await this.auth.requireBusinessRole(
        context.authToken,
        context.user.id,
        businessId,
        ['owner', 'admin', 'editor', 'viewer']
      );
      return this.businesses.getContext(businessId);
    }

    if (!context.widgetKey) {
      throw new AppError('INVALID_INPUT', 'x-widget-key is required for public business context', 400);
    }
    return this.businesses.resolveFromWidget(context.widgetKey, context.clientOrigin);
  }
}
