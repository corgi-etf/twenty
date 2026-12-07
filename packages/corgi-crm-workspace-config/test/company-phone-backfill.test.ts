import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  APPLY_COMPANY_PHONE_BACKFILL_CONFIRMATION,
  buildCompanyPhoneBackfillPlan,
  runCompanyPhoneBackfill,
  type CompanyPhoneBackfillApi,
  type CompanyPhoneRecord,
} from '../src/company-phone-backfill.ts';

const record = (
  id: string,
  firmPhone: string | null,
  phones: CompanyPhoneRecord['phones'] = null,
): CompanyPhoneRecord => ({
  id,
  updatedAt: `2026-12-07T00:00:0${id.length}.000Z`,
  firmPhone,
  phones,
});

test('plans normalized native phones without changing the legacy field', () => {
  const plan = buildCompanyPhoneBackfillPlan([
    record('uk', '+44 20 7946 0958'),
    record('us', '(312) 555-0198'),
    record('empty', '   '),
    record('invalid', 'call the front desk'),
    record('extension', '312-555-0100 ext 42'),
    record('populated', '312-555-0101', {
      primaryPhoneNumber: '3125550199',
      primaryPhoneCountryCode: 'US',
      primaryPhoneCallingCode: '+1',
      additionalPhones: [],
    }),
  ]);

  assert.deepEqual(plan.mutations, [
    {
      id: 'uk',
      expectedUpdatedAt: '2026-12-07T00:00:02.000Z',
      data: {
        phones: {
          primaryPhoneNumber: '2079460958',
          primaryPhoneCountryCode: 'GB',
          primaryPhoneCallingCode: '+44',
          additionalPhones: [],
        },
      },
    },
    {
      id: 'us',
      expectedUpdatedAt: '2026-12-07T00:00:02.000Z',
      data: {
        phones: {
          primaryPhoneNumber: '3125550198',
          primaryPhoneCountryCode: 'US',
          primaryPhoneCallingCode: '+1',
          additionalPhones: [],
        },
      },
    },
  ]);
  assert.deepEqual(plan.invalid, [
    {
      id: 'extension',
      firmPhone: '312-555-0100 ext 42',
      reason: 'extension_not_supported',
    },
    {
      id: 'invalid',
      firmPhone: 'call the front desk',
      reason: 'invalid_phone',
    },
  ]);
  assert.deepEqual(plan.summary, {
    total: 6,
    eligible: 2,
    invalid: 2,
    alreadyPopulated: 1,
    emptyLegacy: 1,
  });
  assert.match(plan.auditHash, /^[a-f0-9]{64}$/u);
  assert.equal(
    plan.auditHash,
    buildCompanyPhoneBackfillPlan([
      record('us', '(312) 555-0198'),
      record('uk', '+44 20 7946 0958'),
      record('populated', '312-555-0101', {
        primaryPhoneNumber: '3125550199',
        primaryPhoneCountryCode: 'US',
        primaryPhoneCallingCode: '+1',
        additionalPhones: [],
      }),
      record('extension', '312-555-0100 ext 42'),
      record('invalid', 'call the front desk'),
      record('empty', '   '),
    ]).auditHash,
  );
});

class FakeApi implements CompanyPhoneBackfillApi {
  writes = 0;
  companies: CompanyPhoneRecord[];

  constructor(companies: CompanyPhoneRecord[]) {
    this.companies = companies;
  }

  async listCompanies(): Promise<CompanyPhoneRecord[]> {
    return structuredClone(this.companies);
  }

  async conditionalPatchCompany(
    id: string,
    expectedUpdatedAt: string,
    data: { phones: NonNullable<CompanyPhoneRecord['phones']> },
  ): Promise<void> {
    const company = this.companies.find((candidate) => candidate.id === id)!;
    if (company.updatedAt !== expectedUpdatedAt)
      throw new Error('CAS conflict');
    if (
      company.phones?.primaryPhoneNumber ||
      (company.phones?.additionalPhones?.length ?? 0) > 0
    ) {
      throw new Error('Refusing to overwrite phones');
    }
    this.writes += 1;
    company.phones = structuredClone(data.phones);
    company.updatedAt = '2026-12-07T01:00:00.000Z';
  }
}

test('previews without writes, applies with a gate, and converges on rerun', async () => {
  const api = new FakeApi([record('company', '312-555-0198')]);

  const preview = await runCompanyPhoneBackfill(api, {
    origin: 'https://crm.corgiinvest.com',
    expectedOrigin: 'https://crm.corgiinvest.com',
    dryRun: true,
    expectedCompanyCount: 1,
  });
  assert.equal(preview.mode, 'preview');
  assert.equal(preview.appliedCount, 0);
  assert.equal(preview.plan.summary.eligible, 1);
  assert.equal(api.writes, 0);

  await assert.rejects(
    runCompanyPhoneBackfill(api, {
      origin: 'https://crm.corgiinvest.com',
      expectedOrigin: 'https://crm.corgiinvest.com',
      dryRun: false,
      expectedCompanyCount: 1,
      confirmation: 'wrong',
      reviewedAuditHash: preview.plan.auditHash,
    }),
    /confirmation/i,
  );
  assert.equal(api.writes, 0);

  const appliedIds: string[] = [];
  const applied = await runCompanyPhoneBackfill(api, {
    origin: 'https://crm.corgiinvest.com',
    expectedOrigin: 'https://crm.corgiinvest.com',
    dryRun: false,
    expectedCompanyCount: 1,
    confirmation: APPLY_COMPANY_PHONE_BACKFILL_CONFIRMATION,
    reviewedAuditHash: preview.plan.auditHash,
    onMutationApplied: async ({ id }) => {
      appliedIds.push(id);
    },
  });
  assert.equal(applied.mode, 'apply');
  assert.equal(applied.appliedCount, 1);
  assert.equal(api.writes, 1);
  assert.deepEqual(appliedIds, ['company']);
  assert.equal(api.companies[0]!.firmPhone, '312-555-0198');

  const rerun = await runCompanyPhoneBackfill(api, {
    origin: 'https://crm.corgiinvest.com',
    expectedOrigin: 'https://crm.corgiinvest.com',
    dryRun: false,
    expectedCompanyCount: 1,
    confirmation: APPLY_COMPANY_PHONE_BACKFILL_CONFIRMATION,
    reviewedAuditHash: buildCompanyPhoneBackfillPlan(api.companies).auditHash,
  });
  assert.equal(rerun.appliedCount, 0);
  assert.equal(api.writes, 1);
});

test('fails closed on incomplete coverage, duplicate identities, and stale writes', async () => {
  assert.throws(
    () =>
      buildCompanyPhoneBackfillPlan([
        record('duplicate', '312-555-0198'),
        record('duplicate', '312-555-0199'),
      ]),
    /duplicate/i,
  );

  const incomplete = new FakeApi([record('only', '312-555-0198')]);
  await assert.rejects(
    runCompanyPhoneBackfill(incomplete, {
      origin: 'https://crm.corgiinvest.com',
      expectedOrigin: 'https://crm.corgiinvest.com',
      dryRun: true,
      expectedCompanyCount: 2,
    }),
    /company count/i,
  );

  const stale = new FakeApi([record('stale', '312-555-0198')]);
  const staleAuditHash = buildCompanyPhoneBackfillPlan(
    stale.companies,
  ).auditHash;
  const originalPatch = stale.conditionalPatchCompany.bind(stale);
  stale.conditionalPatchCompany = async (id, expectedUpdatedAt, data) => {
    stale.companies[0]!.updatedAt = '2026-12-07T02:00:00.000Z';
    await originalPatch(id, expectedUpdatedAt, data);
  };
  await assert.rejects(
    runCompanyPhoneBackfill(stale, {
      origin: 'https://crm.corgiinvest.com',
      expectedOrigin: 'https://crm.corgiinvest.com',
      dryRun: false,
      expectedCompanyCount: 1,
      confirmation: APPLY_COMPANY_PHONE_BACKFILL_CONFIRMATION,
      reviewedAuditHash: staleAuditHash,
    }),
    /CAS conflict/i,
  );
  assert.equal(stale.companies[0]!.phones, null);
});

test('rejects an unapproved origin and a stale preview hash before writes', async () => {
  const api = new FakeApi([record('company', '312-555-0198')]);
  await assert.rejects(
    runCompanyPhoneBackfill(api, {
      origin: 'https://example.com',
      expectedOrigin: 'https://crm.corgiinvest.com',
      dryRun: true,
      expectedCompanyCount: 1,
    }),
    /origin/i,
  );
  assert.equal(api.writes, 0);

  await assert.rejects(
    runCompanyPhoneBackfill(api, {
      origin: 'https://crm.corgiinvest.com',
      expectedOrigin: 'https://crm.corgiinvest.com',
      dryRun: false,
      expectedCompanyCount: 1,
      confirmation: APPLY_COMPANY_PHONE_BACKFILL_CONFIRMATION,
      reviewedAuditHash: '0'.repeat(64),
    }),
    /preview audit hash/i,
  );
  assert.equal(api.writes, 0);
});
