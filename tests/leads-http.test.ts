import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';

type HttpBody = {
  ok?: boolean;
  error?: {
    code: string;
    message: string;
  };
  id?: string;
  organization_id?: string;
};

type WidgetRow = {
  id: string;
  business_id: string;
  allowed_origins: string[] | null;
  enabled: boolean;
};

type BusinessRow = {
  id: string;
  organization_id: string;
  status: string;
};

type MockState = {
  widget: WidgetRow | null;
  widgetError: unknown | null;
  business: BusinessRow | null;
  businessError: unknown | null;
  leadInsertError: unknown | null;
  insertedLeads: Array<Record<string, unknown>>;
  insertedLeadId: string;
};

const mockState = vi.hoisted<MockState>(() => ({
  widget: {
    id: '44444444-4444-4444-8444-444444444444',
    business_id: '11111111-1111-4111-8111-111111111111',
    allowed_origins: ['http://localhost:3000'],
    enabled: true
  },
  widgetError: null,
  business: {
    id: '11111111-1111-4111-8111-111111111111',
    organization_id: '22222222-2222-4222-8222-222222222222',
    status: 'active'
  },
  businessError: null,
  leadInsertError: null,
  insertedLeads: [],
  insertedLeadId: '99999999-9999-4999-8999-999999999999'
}));

function createQueryBuilder(table: string) {
  const filters: Record<string, unknown> = {};
  let insertPayload: Record<string, unknown> | undefined;

  return {
    select() {
      return this;
    },
    insert(payload: Record<string, unknown>) {
      insertPayload = payload;
      return this;
    },
    eq(column: string, value: unknown) {
      filters[column] = value;
      return this;
    },
    async maybeSingle<T>() {
      if (table === 'widget_installations') {
        if (mockState.widgetError) return { data: null, error: mockState.widgetError };
        if (
          mockState.widget &&
          filters.public_key === 'widget-public-key' &&
          filters.enabled === true &&
          mockState.widget.enabled
        ) {
          return { data: mockState.widget as T, error: null };
        }
        return { data: null, error: null };
      }

      if (table === 'businesses') {
        if (mockState.businessError) return { data: null, error: mockState.businessError };
        if (mockState.business && filters.id === mockState.business.id) {
          return { data: mockState.business as T, error: null };
        }
        return { data: null, error: null };
      }

      return { data: null, error: null };
    },
    async single<T>() {
      if (table === 'leads') {
        if (mockState.leadInsertError) return { data: null, error: mockState.leadInsertError };
        if (insertPayload) {
          mockState.insertedLeads.push(insertPayload);
        }
        return { data: { id: mockState.insertedLeadId } as T, error: null };
      }

      return { data: null, error: null };
    }
  };
}

vi.mock('../src/db/clients.js', () => ({
  supabaseAdmin: {
    from(table: string) {
      return createQueryBuilder(table);
    }
  },
  createUserScopedClient: vi.fn()
}));

const { createHttpApp } = await import('../src/http/app.js');

describe('POST /leads', () => {
  let server: Awaited<ReturnType<ReturnType<typeof createHttpApp>['listen']>>;
  let baseUrl: string;

  beforeEach(async () => {
    mockState.widget = {
      id: '44444444-4444-4444-8444-444444444444',
      business_id: '11111111-1111-4111-8111-111111111111',
      allowed_origins: ['http://localhost:3000'],
      enabled: true
    };
    mockState.widgetError = null;
    mockState.business = {
      id: '11111111-1111-4111-8111-111111111111',
      organization_id: '22222222-2222-4222-8222-222222222222',
      status: 'active'
    };
    mockState.businessError = null;
    mockState.leadInsertError = null;
    mockState.insertedLeads = [];

    const app = createHttpApp();
    server = await new Promise<typeof server>(resolve => {
      const instance = app.listen(0, () => resolve(instance));
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close(error => {
        if (error) reject(error);
        else resolve();
      });
    });
  });

  async function postLead(body: Record<string, unknown>, headers?: Record<string, string>) {
    const response = await fetch(`${baseUrl}/leads`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-internal-service-key': env.MCP_INTERNAL_SERVICE_KEY,
        'x-widget-key': 'widget-public-key',
        'x-client-origin': 'http://localhost:3000',
        ...headers
      },
      body: JSON.stringify(body)
    });

    return {
      status: response.status,
      body: await response.json() as HttpBody
    };
  }

  function validLead(overrides: Record<string, unknown> = {}) {
    return {
      intent: 'get_assistant',
      name: 'Nicolas',
      contact: 'correo@example.com',
      businessName: 'ByteFix Demo',
      message: 'Quiero automatizar respuestas.',
      sourcePath: '/trabajo/asistente-ia-negocios',
      website: '',
      formStartedAt: Date.now() - 5_000,
      ...overrides
    };
  }

  it('accepts a valid get_assistant lead', async () => {
    const response = await postLead(validLead());
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ ok: true });
  });

  it('accepts a valid quote lead', async () => {
    const response = await postLead(validLead({ intent: 'quote' }));
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ ok: true });
  });

  it('rejects when contact is missing', async () => {
    const { contact: _contact, ...body } = validLead();
    const response = await postLead(body);
    expect(response.status).toBe(400);
    expect(response.body.error?.code).toBe('INVALID_LEAD');
  });

  it('rejects unknown intent', async () => {
    const response = await postLead(validLead({ intent: 'demo' }));
    expect(response.status).toBe(400);
    expect(response.body.error?.code).toBe('INVALID_LEAD');
  });

  it('rejects honeypot with content', async () => {
    const response = await postLead(validLead({ website: 'spam' }));
    expect(response.status).toBe(400);
    expect(response.body.error?.code).toBe('INVALID_LEAD');
  });

  it('rejects a submission that is too fast', async () => {
    const response = await postLead(validLead({ formStartedAt: Date.now() - 200 }));
    expect(response.status).toBe(400);
    expect(response.body.error?.code).toBe('INVALID_LEAD');
  });

  it('rejects unknown properties', async () => {
    const response = await postLead({ ...validLead(), extraField: 'unexpected' });
    expect(response.status).toBe(400);
    expect(response.body.error?.code).toBe('INVALID_LEAD');
  });

  it('rejects a message longer than the limit', async () => {
    const response = await postLead(validLead({ message: 'x'.repeat(2001) }));
    expect(response.status).toBe(400);
    expect(response.body.error?.code).toBe('INVALID_LEAD');
  });

  it('rejects an invalid service key', async () => {
    const response = await postLead(validLead(), {
      'x-internal-service-key': 'invalid-service-key'
    });
    expect(response.status).toBe(401);
    expect(response.body.error?.code).toBe('UNAUTHORIZED');
  });

  it('rejects an unknown widget', async () => {
    mockState.widget = null;
    const response = await postLead(validLead());
    expect(response.status).toBe(400);
    expect(response.body.error?.code).toBe('INVALID_LEAD');
  });

  it('rejects an origin that is not allowed', async () => {
    const response = await postLead(validLead(), {
      'x-client-origin': 'https://not-allowed.example.com'
    });
    expect(response.status).toBe(403);
    expect(response.body.error?.code).toBe('ORIGIN_NOT_ALLOWED');
  });

  it('resolves organization_id and business_id from the widget', async () => {
    await postLead(validLead());
    expect(mockState.insertedLeads[0]).toMatchObject({
      organization_id: '22222222-2222-4222-8222-222222222222',
      business_id: '11111111-1111-4111-8111-111111111111',
      widget_installation_id: '44444444-4444-4444-8444-444444444444'
    });
  });

  it('inserts the lead with status new', async () => {
    await postLead(validLead());
    expect(mockState.insertedLeads[0]?.status).toBe('new');
  });

  it('does not return internal data', async () => {
    const response = await postLead(validLead());
    expect(response.body).toEqual({ ok: true });
    expect(response.body.id).toBeUndefined();
    expect(response.body.organization_id).toBeUndefined();
  });

  it('returns 429 when the widget rate limit is exceeded', async () => {
    let lastResponse = await postLead(validLead());
    for (let index = 0; index < 10; index += 1) {
      lastResponse = await postLead(validLead({ contact: `correo${index}@example.com` }));
    }

    expect(lastResponse.status).toBe(429);
    expect(lastResponse.body.error?.code).toBe('RATE_LIMITED');
  });
});
