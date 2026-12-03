import { describe, expect, it, vi } from 'vitest';

import { buildCompanyOutreachSummaries } from 'src/modules/outreach/services/company-outreach-summary.service';

const COMPANY_ONE = '00000001-0000-4000-8000-000000000000';
const COMPANY_TWO = '00000002-0000-4000-8000-000000000000';
const EW = '00000003-0000-4000-8000-000000000000';
const INTERNAL = '00000004-0000-4000-8000-000000000000';
const UNKNOWN_OWNER = '00000005-0000-4000-8000-000000000000';

describe('buildCompanyOutreachSummaries', () => {
  it('reports exhaustive contact, ownership, method, timestamp, and profile totals', async () => {
    const companyReader = {
      findCompaniesByIds: vi.fn().mockResolvedValue([
        {
          id: COMPANY_ONE,
          name: 'Example RIA',
          firmType: 'RIA',
          assetsUnderManagement: '$1.2B',
          employees: 25,
          totalAccounts: '1,250',
          investmentAdviserRepresentatives: '18',
        },
        {
          id: COMPANY_TWO,
          name: 'No Contact Capital',
          firmType: null,
          assetsUnderManagement: null,
          employees: null,
          totalAccounts: null,
          investmentAdviserRepresentatives: null,
        },
      ]),
      listActivitiesByCompanyIds: vi.fn().mockResolvedValue([
        {
          id: 'activity-1',
          companyId: COMPANY_ONE,
          activityType: 'PHONE_CALL',
          occurredAt: '2026-10-01T12:00:00.000Z',
          createdAt: '2026-10-01T12:01:00.000Z',
          wholesalerId: EW,
        },
        {
          id: 'activity-2',
          companyId: COMPANY_ONE,
          activityType: 'Email',
          occurredAt: null,
          createdAt: '2026-10-03T12:00:00.000Z',
          wholesalerId: INTERNAL,
        },
        {
          id: 'activity-3',
          companyId: COMPANY_ONE,
          activityType: 'LinkedIn Message',
          occurredAt: 'not-a-date',
          createdAt: '2026-10-02T12:00:00.000Z',
          wholesalerId: UNKNOWN_OWNER,
        },
        {
          id: 'activity-4',
          companyId: COMPANY_ONE,
          activityType: 'Conference',
          occurredAt: '2026-09-30T12:00:00.000Z',
          createdAt: '2026-09-30T12:00:00.000Z',
          wholesalerId: null,
        },
      ]),
    };
    const roleReader = {
      findRolesByIds: vi.fn().mockResolvedValue([
        { id: EW, wholesalerRole: ' ew ' },
        { id: INTERNAL, wholesalerRole: 'BDR'},
      ]),
    };

    const summaries = await buildCompanyOutreachSummaries({
      companyIds: [COMPANY_ONE, COMPANY_TWO],
      companyReader,
      roleReader,
    });

    expect(summaries).toEqual([
      {
        companyId: COMPANY_ONE,
        profile: {
          name: 'Example RIA',
          firmType: 'RIA',
          assetsUnderManagement: '$1.2B',
          employees: 25,
          totalAccounts: '1,250',
          investmentAdviserRepresentatives: '18',
        },
        contacted: true,
        lastContactedAt: '2026-10-03T12:00:00.000Z',
        totalCount: 4,
        internalCount: 2,
        externalCount: 1,
        unassignedCount: 1,
        methodCounts: {
          phoneCall: 1,
          email: 1,
          linkedin: 1,
          meeting: 0,
          other: 1,
        },
      },
      {
        companyId: COMPANY_TWO,
        profile: {
          name: 'No Contact Capital',
          firmType: null,
          assetsUnderManagement: null,
          employees: null,
          totalAccounts: null,
          investmentAdviserRepresentatives: null,
        },
        contacted: false,
        lastContactedAt: null,
        totalCount: 0,
        internalCount: 0,
        externalCount: 0,
        unassignedCount: 0,
        methodCounts: {
          phoneCall: 0,
          email: 0,
          linkedin: 0,
          meeting: 0,
          other: 0,
        },
      },
    ]);
    expect(roleReader.findRolesByIds).toHaveBeenCalledWith([
      EW,
      INTERNAL,
      UNKNOWN_OWNER,
    ]);
  });

  it('fails closed when the data layer omits a requested company', async () => {
    await expect(
      buildCompanyOutreachSummaries({
        companyIds: [COMPANY_ONE],
        companyReader: {
          findCompaniesByIds: vi.fn().mockResolvedValue([]),
          listActivitiesByCompanyIds: vi.fn().mockResolvedValue([]),
        },
        roleReader: { findRolesByIds: vi.fn().mockResolvedValue([]) },
      }),
    ).rejects.toThrow('Company summary query omitted a requested company');
  });
});
