import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildCompanyPhoneBackfillPlan } from '../src/company-phone-backfill.ts';
import {
  assertCompanyPhoneBackfillManifest,
  createCompanyPhoneBackfillManifest,
} from '../src/company-phone-backfill-cli.ts';

const workspaceId = '11111111-1111-4111-8111-111111111111';

test('creates and validates an exact-workspace phone preview manifest', () => {
  const plan = buildCompanyPhoneBackfillPlan([
    {
      id: 'company-1',
      updatedAt: '2026-12-07T00:00:00.000Z',
      firmPhone: '312-555-0198',
      phones: null,
    },
  ]);
  const manifest = createCompanyPhoneBackfillManifest({
    workspaceId,
    origin: 'https://crm.corgiinvest.com',
    expectedCompanyCount: 1,
    plan,
  });

  assert.deepEqual(assertCompanyPhoneBackfillManifest(manifest), manifest);
  assert.equal(manifest.plan.auditHash, plan.auditHash);
});

test('rejects a tampered, cross-tenant, or incomplete preview manifest', () => {
  const plan = buildCompanyPhoneBackfillPlan([
    {
      id: 'company-1',
      updatedAt: '2026-12-07T00:00:00.000Z',
      firmPhone: '312-555-0198',
      phones: null,
    },
  ]);
  const manifest = createCompanyPhoneBackfillManifest({
    workspaceId,
    origin: 'https://crm.corgiinvest.com',
    expectedCompanyCount: 1,
    plan,
  });

  const tampered = structuredClone(manifest);
  tampered.plan.mutations[0]!.data.phones.primaryPhoneNumber = '3125550100';
  assert.throws(
    () => assertCompanyPhoneBackfillManifest(tampered),
    /audit hash/i,
  );

  assert.throws(
    () =>
      assertCompanyPhoneBackfillManifest({
        ...manifest,
        workspaceId: 'not-a-workspace-id',
      }),
    /workspace/i,
  );
  assert.throws(
    () =>
      assertCompanyPhoneBackfillManifest({
        ...manifest,
        expectedCompanyCount: 2,
      }),
    /company count/i,
  );
});
