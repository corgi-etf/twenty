import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createCompanyPhoneBackfillApi } from '../src/company-phone-backfill-api.ts';
import type {
  WorkspaceConfigRequestContext,
  WorkspaceConfigResponse,
} from '../src/twenty-api.ts';

const response = (body: unknown, status = 200): WorkspaceConfigResponse => {
  let disposed = false;

  return {
    ok: () => status >= 200 && status < 300,
    status: () => status,
    headers: () => ({}),
    json: async () => body,
    dispose: async () => {
      disposed = true;
    },
    get disposed() {
      return disposed;
    },
  } as WorkspaceConfigResponse;
};

test('lists every company page and conditionally patches only native phones', async () => {
  const calls: Array<{ method: string; url: string; data?: unknown }> = [];
  const responses = [
    response({
      data: {
        companies: [
          {
            id: 'company-1',
            updatedAt: '2026-12-07T00:00:00.000Z',
            firmPhone: '312-555-0198',
            phones: null,
          },
        ],
      },
      pageInfo: { hasNextPage: true, endCursor: 'company-1' },
    }),
    response({
      data: {
        companies: [
          {
            id: 'company-2',
            updatedAt: '2026-12-07T00:00:00.000Z',
            firmPhone: null,
            phones: null,
          },
        ],
      },
      pageInfo: { hasNextPage: false, endCursor: null },
    }),
    response({ data: { updateCompanies: [{ id: 'company-1' }] } }),
  ];
  const request = {
    get: async (url: string) => {
      calls.push({ method: 'GET', url });
      return responses.shift()!;
    },
    post: async () => {
      throw new Error('Unexpected POST');
    },
    patch: async (url: string, options: { data?: unknown }) => {
      calls.push({ method: 'PATCH', url, data: options.data });
      return responses.shift()!;
    },
  } as WorkspaceConfigRequestContext;
  const api = createCompanyPhoneBackfillApi({
    request,
    origin: 'https://crm.corgiinvest.com',
    requestGate: (operation) => operation(),
  });

  const companies = await api.listCompanies();
  assert.deepEqual(
    companies.map(({ id }) => id),
    ['company-1', 'company-2'],
  );
  await api.conditionalPatchCompany('company-1', '2026-12-07T00:00:00.000Z', {
    phones: {
      primaryPhoneNumber: '3125550198',
      primaryPhoneCountryCode: 'US',
      primaryPhoneCallingCode: '+1',
      additionalPhones: [],
    },
  });

  assert.match(calls[0]!.url, /\/rest\/companies\?limit=100&depth=0$/u);
  assert.match(calls[1]!.url, /starting_after=company-1/u);
  assert.match(calls[2]!.url, /updatedAt%5Beq%5D/u);
  assert.deepEqual(calls[2]!.data, {
    phones: {
      primaryPhoneNumber: '3125550198',
      primaryPhoneCountryCode: 'US',
      primaryPhoneCallingCode: '+1',
      additionalPhones: [],
    },
  });
});

test('fails closed when a conditional phone update matches no company', async () => {
  const request = {
    get: async () => response({ data: { companies: [] } }),
    post: async () => response({}),
    patch: async () => response({ data: { updateCompanies: [] } }),
  } as WorkspaceConfigRequestContext;
  const api = createCompanyPhoneBackfillApi({
    request,
    origin: 'https://crm.corgiinvest.com',
    requestGate: (operation) => operation(),
  });

  await assert.rejects(
    api.conditionalPatchCompany('company-1', 'stale', {
      phones: {
        primaryPhoneNumber: '3125550198',
        primaryPhoneCountryCode: 'US',
        primaryPhoneCallingCode: '+1',
        additionalPhones: [],
      },
    }),
    /concurrency conflict/i,
  );
});
