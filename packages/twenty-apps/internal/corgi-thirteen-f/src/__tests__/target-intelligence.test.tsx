import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { TargetHolderResults } from 'src/front-components/thirteen-f-workspace/target-holder-results';
import { callCompanyOutreachSummaries } from 'src/front-components/thirteen-f-workspace/company-outreach-client';
import {
  loadTargetIntelligence,
  targetTickerFrom,
} from 'src/front-components/thirteen-f-workspace/target-intelligence';
import type {
  CompanyOutreachSummary,
  PageEnvelope,
  TargetFirmMatch,
} from 'src/front-components/thirteen-f-workspace/types';

const companyId = (index: number) =>
  `${index.toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`;

const match = (index: number): TargetFirmMatch => ({
  firmId: `${(0x10000000 + index).toString(16)}-0000-4000-8000-000000000000`,
  legalName: `Firm ${index}`,
  cik: String(index).padStart(10, '0'),
  crmCompanyId: companyId(index),
  targetTicker: 'CHYG',
  asOfDate: '2026-06-30',
  dateBasis: 'LEGACY_AS_OF_UNVERIFIED',
  coverage: 'PARTIAL',
  comparableAssets: [
    {
      securityId: `200000${String(index).padStart(2, '0')}-0000-4000-8000-000000000000`,
      ticker: 'SHYG',
      issuerName: 'iShares 0-5 Year High Yield Corporate Bond ETF',
      sharesOrPrincipal: '1250',
      reportedValue: '52000',
      reportedValueUnit: 'USD',
      portfolioPercent: '1.25',
      ownershipPercent: '0.03',
    },
  ],
  distinctComparableAssets: 1,
  comparableExposurePercent: '1.25',
  positionCount: 100,
  totalReportedValue: '4000000',
});

const summary = (index: number, contacted: boolean): CompanyOutreachSummary => ({
  companyId: companyId(index),
  profile: {
    name: `Firm ${index}`,
    firmType: 'RIA',
    assetsUnderManagement: '$2.5B',
    employees: 42,
    totalAccounts: '1,250',
    investmentAdviserRepresentatives: '25',
  },
  contacted,
  lastContactedAt: contacted ? '2026-11-20T12:00:00.000Z' : null,
  totalCount: contacted ? 3 : 0,
  internalCount: contacted ? 2 : 0,
  externalCount: contacted ? 1 : 0,
  unassignedCount: 0,
  methodCounts: {
    phoneCall: contacted ? 1 : 0,
    email: contacted ? 1 : 0,
    linkedin: contacted ? 1 : 0,
    meeting: 0,
    other: 0,
  },
});

describe('target intelligence', () => {
  it.each([
    [' CHYG ', 'CHYG'],
    ['chyg', 'CHYG'],
    ['BRK.B', 'BRK.B'],
    ['not a ticker', null],
    ['', null],
  ])('parses %j as an exact ticker candidate', (input, expected) => {
    expect(targetTickerFrom(input)).toBe(expected);
  });

  it('loads every target-holder page, batches linked companies, and keeps honest denominators', async () => {
    const firstItems = Array.from({ length: 100 }, (_, index) => match(index + 1));
    const secondItems = [
      match(101),
      { ...match(102), crmCompanyId: null },
    ];
    const queryTargetHolders = vi
      .fn<
        (input: {
          targetTicker: string;
          cursor?: string;
          limit: number;
        }) => Promise<PageEnvelope<TargetFirmMatch>>
      >()
      .mockResolvedValueOnce({
        items: firstItems,
        totalCount: 102,
        pageInfo: { hasNextPage: true, endCursor: 'page-2' },
      })
      .mockResolvedValueOnce({
        items: secondItems,
        totalCount: 102,
        pageInfo: { hasNextPage: false, endCursor: null },
      });
    const queryCompanySummaries = vi
      .fn<(companyIds: string[]) => Promise<CompanyOutreachSummary[]>>()
      .mockImplementation(async (companyIds) =>
        companyIds.map((id) => {
          const index = Number.parseInt(id.slice(0, 8), 16);
          return { ...summary(index, index <= 40), companyId: id };
        }),
      );

    const intelligence = await loadTargetIntelligence('CHYG', {
      queryTargetHolders,
      queryCompanySummaries,
    });

    expect(queryTargetHolders).toHaveBeenNthCalledWith(1, {
      targetTicker: 'CHYG',
      limit: 100,
    });
    expect(queryTargetHolders).toHaveBeenNthCalledWith(2, {
      targetTicker: 'CHYG',
      cursor: 'page-2',
      limit: 100,
    });
    expect(queryCompanySummaries.mock.calls.map(([ids]) => ids.length)).toEqual([
      100,
      1,
    ]);
    expect(intelligence).toMatchObject({
      totalCount: 102,
      linkedCompanyCount: 101,
      contactedLinkedCount: 40,
      unmappedFirmCount: 1,
    });
    expect(intelligence.matches).toHaveLength(102);
  });

  it('calls the authenticated CRM summary route without exposing 13F credentials', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new globalThis.Response(JSON.stringify({ items: [summary(1, true)] }), {
        status: 200,
      }),
    );

    await expect(
      callCompanyOutreachSummaries([companyId(1)], {
        apiUrl: 'https://crm.example.test',
        accessToken: 'twenty-user-token',
        fetcher,
      }),
    ).resolves.toEqual([summary(1, true)]);
    expect(fetcher).toHaveBeenCalledWith(
      'https://crm.example.test/s/outreach/company-summaries',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer twenty-user-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ companyIds: [companyId(1)] }),
      }),
    );
  });

  it('fails closed on repeated cursors and an over-100-page result', async () => {
    const repeated = vi.fn().mockResolvedValue({
      items: [],
      totalCount: 1,
      pageInfo: { hasNextPage: true, endCursor: 'same' },
    });
    await expect(
      loadTargetIntelligence('CHYG', {
        queryTargetHolders: repeated,
        queryCompanySummaries: vi.fn(),
      }),
    ).rejects.toThrow('repeated cursor');

    let page = 0;
    await expect(
      loadTargetIntelligence('CHYG', {
        queryTargetHolders: vi.fn().mockImplementation(async () => ({
          items: [],
          totalCount: 101,
          pageInfo: { hasNextPage: true, endCursor: `page-${++page}` },
        })),
        queryCompanySummaries: vi.fn(),
      }),
    ).rejects.toThrow('exceeded 100 pages');
  });

  it('renders primary linked rate, lower bound, unmapped firms, comparables, size, and contact detail', () => {
    const html = renderToStaticMarkup(
      <TargetHolderResults
        intelligence={{
          targetTicker: 'CHYG',
          totalCount: 3,
          linkedCompanyCount: 2,
          contactedLinkedCount: 1,
          unmappedFirmCount: 1,
          matches: [
            { match: match(1), outreach: summary(1, true) },
            { match: match(2), outreach: summary(2, false) },
            { match: { ...match(3), crmCompanyId: null }, outreach: null },
          ],
        }}
        onOpenCompany={() => undefined}
      />,
    );

    expect(html).toContain('50%');
    expect(html).toContain('contacted linked companies');
    expect(html).toContain('33.3%');
    expect(html).toContain('known lower bound across all matching firms');
    expect(html).toContain('1 unmapped firm');
    expect(html).toContain('SHYG');
    expect(html).toContain('1.25%');
    expect(html).toContain('$2.5B');
    expect(html).toContain('42');
    expect(html).toContain('Internal 2 · External 1 · Unassigned 0');
    expect(html).toContain('Email 1 · Phone 1 · LinkedIn 1');
  });
});
