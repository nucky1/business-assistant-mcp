import type { SupabaseClient } from '@supabase/supabase-js';
import { createUserScopedClient } from '../db/clients.js';
import { AppError } from '../errors/app-error.js';
import type { AuthenticatedUser, OrganizationRole } from '../types/domain.js';

export class AuthService {
  async authenticate(accessToken: string): Promise<AuthenticatedUser> {
    const client = createUserScopedClient(accessToken);
    const { data, error } = await client.auth.getUser(accessToken);
    if (error || !data.user) {
      throw new AppError('UNAUTHORIZED', 'Invalid or expired Supabase access token', 401);
    }
    return {
      id: data.user.id,
      ...(data.user.email ? { email: data.user.email } : {})
    };
  }

  async requireBusinessRole(
    accessToken: string,
    userId: string,
    businessId: string,
    allowedRoles: OrganizationRole[]
  ): Promise<{ organizationId: string; role: OrganizationRole; client: SupabaseClient }> {
    const client = createUserScopedClient(accessToken);
    const { data: business, error: businessError } = await client
      .from('businesses')
      .select('id, organization_id, status')
      .eq('id', businessId)
      .maybeSingle();

    if (businessError || !business) {
      throw new AppError('FORBIDDEN', 'The user does not have access to this business', 403);
    }

    const { data: membership, error: membershipError } = await client
      .from('organization_members')
      .select('role, status')
      .eq('organization_id', business.organization_id)
      .eq('user_id', userId)
      .maybeSingle();

    if (membershipError || !membership || membership.status !== 'active') {
      throw new AppError('FORBIDDEN', 'Active organization membership is required', 403);
    }

    const role = membership.role as OrganizationRole;
    if (!allowedRoles.includes(role)) {
      throw new AppError('FORBIDDEN', `Required role: ${allowedRoles.join(', ')}`, 403);
    }

    return { organizationId: business.organization_id as string, role, client };
  }
}
