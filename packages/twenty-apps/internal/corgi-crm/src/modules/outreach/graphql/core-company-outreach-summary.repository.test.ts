import { describe, expect, it, vi } from 'vitest';

import { CoreCompanyOutreachSummaryRepository } from 'src/modules/outreach/graphql/core-company-outreach-summary.repository';

const COMPANY_ID = '00000001-0000-4000-8000-000000000000';

describe('CoreCompanyOutreachSummaryRepository', () => {
  it('reads only the approved company profile fields', async () => {
    const request = vi.fn().mockResolvedValue({
      companies: {
        edges: [
          {
            node: {
              id: COMPANY_ID,
              name: 'Example RIA',
              firmType: 'RIA',
              assetsUnderManagement: '$1B',
              employees: 10,
              totalAccounts: '500',
              investmentAdviserRepresentatives: '8',
            },
          },
        ],
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    });
    const repository = new CoreCompanyOutreachSummaryRepository({ request });

    await expect(repository.findCompaniesByIds([COMPANY_ID])).resolves.toEqual([
      {
        id: COMPANY_ID,
        name: 'Example RIA',
        firmType: 'RIA',
        assetsUnderManagement: '$1B',
        employees: 10,
        totalAccounts: '500',
        investmentAdviserRepresentatives: '8',
      },
    ]);

    const selection = request.mock.calls[0]![0];
    expect(selection.variables).toEqual({ companyIds: [COMPANY_ID], first: 100 });
    expect(selection.document).not.toMatch(/notes|email|phone|body/i);
  });

  it('paginates activities and rejects a repeated cursor', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        outreachActivities: {
          edges: [
            {
              node: {
                id: 'activity-1',
                companyId: COMPANY_ID,
                activityType: 'EMAIL',
                occurredAt: null,
                createdAt: '2026-10-01T00:00:00.000Z',
                wholesalerId: null,
              },
            },
          ],
          pageInfo: { hasNextPage: true, endCursor: 'same' },
        },
      })
      .mockResolvedValueOnce({
        outreachActivities: {
          edges: [],
          pageInfo: { hasNextPage: true, endCursor: 'same' },
        },
      });
    const repository = new CoreCompanyOutreachSummaryRepository({ request });

    await expect(
      repository.listActivitiesByCompanyIds([COMPANY_ID]),
    ).rejects.toThrow('repeated cursor');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('rejects records outside the requested company set', async () => {
    const request = vi.fn().mockResolvedValue({
      outreachActivities: {
        edges: [
          {
            node: {
              id: 'activity-1',
              companyId: '00000002-0000-4000-8000-000000000000',
              activityType: 'EMAIL',
              occurredAt: null,
              createdAt: '2026-10-01T00:00:00.000Z',
              wholesalerId: null,
            },
          },
        ],
        pageInfo: { hasNextPage: false },
      },
    });

    await expect(
      new CoreCompanyOutreachSummaryRepository({ request }).listActivitiesByCompanyIds([
        COMPANY_ID,
      ]),
    ).rejects.toThrow('another company');
  });
});
