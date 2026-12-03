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
  mappingSetVersion: '2026-12-03.1',
  mappingMode: 'NORMALIZED_DICTIONARY',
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
      mappingRelationship: 'PEER_FUND',
      mappingSource: 'CURATED',
      mappingRank: 1,
      mappingConfidence: '0.95',
      mappingWeightPercent: null,
      mappingRationale: 'Reviewed high-yield peer',
    },
  ],
  distinctComparableAssets: 1,
  comparableExposurePercent: '1.25',
  positionCount: 100,
  totalReportedValue: '4000000',
});

const summary = (
  index: number,
  contacted: boolean,
): CompanyOutreachSummary => ({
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
    const firstItems = Array.from({ length: 100 }, (_, index) =>
      match(index + 1),
    );
    const secondItems = [match(101), { ...match(102), crmCompanyId: null }];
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
    expect(queryCompanySummaries.mock.calls.map(([ids]) => ids.length)).toEqual(
      [100, 1],
    );
    expect(intelligence).toMatchObject({
      totalCount: 102,
      linkedCompanyCount: 101,
      contactedLinkedCount: 40,
      outreachProfiledCompanyCount: 101,
      outreachUnavailableCompanyCount: 0,
      unmappedFirmCount: 1,
      peerFundFirmCount: 102,
      peerFundLinkedFirmCount: 101,
      peerFundContactedFirmCount: 40,
      peerFundOutreachProfiledFirmCount: 101,
      peerFundOutreachUnavailableFirmCount: 0,
      peerFundUnmappedFirmCount: 1,
    });
    expect(intelligence.matches).toHaveLength(102);
  });

  it.each([
    {
      label: 'unavailable',
      queryCompanySummaries: vi
        .fn<(companyIds: string[]) => Promise<CompanyOutreachSummary[]>>()
        .mockRejectedValue(new Error('route unavailable')),
      expectedProfiled: 0,
      expectedUnavailable: 3,
      expectedContacted: 0,
    },
    {
      label: 'incomplete',
      queryCompanySummaries: vi
        .fn<(companyIds: string[]) => Promise<CompanyOutreachSummary[]>>()
        .mockResolvedValue([summary(1, true)]),
      expectedProfiled: 1,
      expectedUnavailable: 2,
      expectedContacted: 1,
    },
  ])(
    'keeps all target holders when CRM outreach enrichment is $label',
    async ({
      queryCompanySummaries,
      expectedProfiled,
      expectedUnavailable,
      expectedContacted,
    }) => {
      const intelligence = await loadTargetIntelligence('CHYG', {
        queryTargetHolders: vi.fn().mockResolvedValue({
          items: [match(1), match(2), match(3)],
          totalCount: 3,
          pageInfo: { hasNextPage: false, endCursor: null },
        }),
        queryCompanySummaries,
      });

      expect(intelligence.matches).toHaveLength(3);
      expect(intelligence).toMatchObject({
        linkedCompanyCount: 3,
        contactedLinkedCount: expectedContacted,
        outreachProfiledCompanyCount: expectedProfiled,
        outreachUnavailableCompanyCount: expectedUnavailable,
        peerFundFirmCount: 3,
        peerFundLinkedFirmCount: 3,
        peerFundContactedFirmCount: expectedContacted,
        peerFundOutreachProfiledFirmCount: expectedProfiled,
        peerFundOutreachUnavailableFirmCount: expectedUnavailable,
        peerFundUnmappedFirmCount: 0,
      });
    },
  );

  it('excludes reference-only firms from the peer-fund contacted denominator', async () => {
    const referenceOnly = {
      ...match(3),
      comparableAssets: [
        {
          ...match(3).comparableAssets[0]!,
          mappingRelationship: 'REFERENCE_ASSET' as const,
          ticker: 'KWH',
        },
      ],
    };
    const intelligence = await loadTargetIntelligence('CHYG', {
      queryTargetHolders: vi.fn().mockResolvedValue({
        items: [match(1), match(2), referenceOnly],
        totalCount: 3,
        pageInfo: { hasNextPage: false, endCursor: null },
      }),
      queryCompanySummaries: vi
        .fn()
        .mockResolvedValue([
          summary(1, true),
          summary(2, false),
          summary(3, true),
        ]),
    });

    expect(intelligence).toMatchObject({
      totalCount: 3,
      contactedLinkedCount: 2,
      outreachProfiledCompanyCount: 3,
      peerFundFirmCount: 2,
      peerFundLinkedFirmCount: 2,
      peerFundContactedFirmCount: 1,
      peerFundOutreachProfiledFirmCount: 2,
      peerFundOutreachUnavailableFirmCount: 0,
      peerFundUnmappedFirmCount: 0,
    });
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

  it.each([
    ['invalid company id', { companyId: 'not-a-uuid' }],
    ['missing profile', { profile: null }],
    [
      'negative employees',
      { profile: { ...summary(1, true).profile, employees: -1 } },
    ],
    ['fractional count', { totalCount: 1.5 }],
    ['invalid nullable date', { lastContactedAt: 'not-a-date' }],
    [
      'impossible offset date',
      { lastContactedAt: '2026-02-30T12:00:00+05:00' },
    ],
    [
      'negative method count',
      {
        methodCounts: {
          ...summary(1, true).methodCounts,
          email: -1,
        },
      },
    ],
  ])('rejects a malformed outreach item: %s', async (_label, patch) => {
    const malformed = { ...summary(1, true), ...patch };
    const fetcher = vi.fn().mockResolvedValue(
      new globalThis.Response(JSON.stringify({ items: [malformed] }), {
        status: 200,
      }),
    );

    await expect(
      callCompanyOutreachSummaries([companyId(1)], {
        apiUrl: 'https://crm.example.test',
        accessToken: 'twenty-user-token',
        fetcher,
      }),
    ).rejects.toThrow('company_outreach_response_malformed');
  });

  it('accepts a strictly valid outreach timestamp with an offset', async () => {
    const offsetSummary = {
      ...summary(1, true),
      lastContactedAt: '2026-11-20T07:00:00-05:00',
    };
    const fetcher = vi.fn().mockResolvedValue(
      new globalThis.Response(JSON.stringify({ items: [offsetSummary] }), {
        status: 200,
      }),
    );

    await expect(
      callCompanyOutreachSummaries([companyId(1)], {
        apiUrl: 'https://crm.example.test',
        accessToken: 'twenty-user-token',
        fetcher,
      }),
    ).resolves.toEqual([offsetSummary]);
  });

  it('rejects unrequested and duplicate company summaries', async () => {
    const call = (items: CompanyOutreachSummary[]) =>
      callCompanyOutreachSummaries([companyId(1)], {
        apiUrl: 'https://crm.example.test',
        accessToken: 'twenty-user-token',
        fetcher: vi
          .fn()
          .mockResolvedValue(
            new globalThis.Response(JSON.stringify({ items }), { status: 200 }),
          ),
      });

    await expect(call([summary(2, true)])).rejects.toThrow(
      'company_outreach_response_malformed',
    );
    await expect(call([summary(1, true), summary(1, false)])).rejects.toThrow(
      'company_outreach_response_malformed',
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
          outreachProfiledCompanyCount: 2,
          outreachUnavailableCompanyCount: 0,
          unmappedFirmCount: 1,
          peerFundFirmCount: 3,
          peerFundLinkedFirmCount: 2,
          peerFundContactedFirmCount: 1,
          peerFundOutreachProfiledFirmCount: 2,
          peerFundOutreachUnavailableFirmCount: 0,
          peerFundUnmappedFirmCount: 1,
          matches: [
            { match: match(1), outreach: summary(1, true) },
            { match: match(2), outreach: summary(2, false) },
            {
              match: {
                ...match(3),
                crmCompanyId: null,
                comparableExposurePercent: null,
                totalReportedValue: null,
              },
              outreach: null,
            },
          ],
        }}
        onOpenCompany={() => undefined}
      />,
    );

    expect(html).toContain('50%');
    expect(html).toContain('Peer-fund firms contacted');
    expect(html).toContain(
      'contacted among peer-fund firms with available outreach profiles',
    );
    expect(html).toContain('33.3%');
    expect(html).toContain('peer-fund known lower bound');
    expect(html).toContain('All mapped-asset firms contacted');
    expect(html).toContain('all mapped-asset known lower bound');
    expect(html).toContain('1 unmapped firm');
    expect(html).toContain('SHYG');
    expect(html).toContain('1.25%');
    expect(html).toContain('$2.5B');
    expect(html).toContain('42');
    expect(html).toContain('Internal 2 · External 1 · Unassigned 0');
    expect(html).toContain('Email 1 · Phone 1 · LinkedIn 1');
    expect(html).toContain('Mapped exposure (not a similarity score)');
    expect(html).toContain('1.25% average');
    expect(html).toContain('2 of 3 matching firms have known exposure');
    expect(html).toContain('Median portfolio $4M');
    expect(html).toContain('2 of 3 known portfolio values');
    expect(html).toContain('Median AUM $2.5B');
    expect(html).toContain('Median employees 42');
    expect(html).toContain('2 of 3 matching firms have CRM size profiles');
    expect(html).toContain('Full result-set summary');
    expect(html).toContain('use all 3 matching firms');
    expect(html).toContain('aria-label="Filter and sort matching firms"');
    expect(html).toContain('Showing 3 of 3 firms');
    expect(html).toContain('Peer exposure');
    expect(html).toContain('Reset filters and sorting');
  });

  it('groups mapped holdings by relationship and shows provenance without calling every asset a peer', () => {
    const base = match(1);
    const assets = [
      base.comparableAssets[0]!,
      {
        ...base.comparableAssets[0]!,
        securityId: '30000001-0000-4000-8000-000000000000',
        ticker: 'KWH',
        mappingRelationship: 'REFERENCE_ASSET' as const,
        mappingRank: 2,
        mappingConfidence: '0.9',
        mappingRationale: 'Power infrastructure reference, not a peer fund',
      },
      {
        ...base.comparableAssets[0]!,
        securityId: '30000002-0000-4000-8000-000000000000',
        ticker: 'NVDA',
        mappingRelationship: 'PORTFOLIO_CONSTITUENT' as const,
        mappingSource: 'LATEST_HOLDINGS' as const,
        mappingRank: 3,
        mappingConfidence: '0.8',
      },
      {
        ...base.comparableAssets[0]!,
        securityId: '30000003-0000-4000-8000-000000000000',
        ticker: 'CHYG',
        mappingRelationship: 'SELF_FUND' as const,
        mappingSource: 'FUND_METADATA' as const,
        mappingRank: 4,
        mappingConfidence: '1',
      },
    ];
    const html = renderToStaticMarkup(
      <TargetHolderResults
        intelligence={{
          targetTicker: 'CHYG',
          totalCount: 1,
          linkedCompanyCount: 1,
          contactedLinkedCount: 0,
          outreachProfiledCompanyCount: 1,
          outreachUnavailableCompanyCount: 0,
          unmappedFirmCount: 0,
          peerFundFirmCount: 1,
          peerFundLinkedFirmCount: 1,
          peerFundContactedFirmCount: 0,
          peerFundOutreachProfiledFirmCount: 1,
          peerFundOutreachUnavailableFirmCount: 0,
          peerFundUnmappedFirmCount: 0,
          matches: [
            {
              match: {
                ...base,
                comparableAssets: assets,
                distinctComparableAssets: assets.length,
              },
              outreach: summary(1, false),
            },
          ],
        }}
        onOpenCompany={() => undefined}
      />,
    );

    expect(html).toContain('CHYG mapped-asset holders');
    expect(html).toContain('Peer fund');
    expect(html).toContain('Reference asset');
    expect(html).toContain('Portfolio constituent');
    expect(html).toContain('Self');
    expect(html).toContain('Curated · Confidence 90% · Rank 2');
    expect(html).toContain('Latest holdings · Confidence 80% · Rank 3');
    expect(html).toContain('Dictionary 2026-12-03.1');
    expect(html).toContain('Power infrastructure reference, not a peer fund');
  });

  it('labels partial outreach coverage without treating missing summaries as not contacted', () => {
    const html = renderToStaticMarkup(
      <TargetHolderResults
        intelligence={{
          targetTicker: 'CHYG',
          totalCount: 2,
          linkedCompanyCount: 2,
          contactedLinkedCount: 1,
          outreachProfiledCompanyCount: 1,
          outreachUnavailableCompanyCount: 1,
          unmappedFirmCount: 0,
          peerFundFirmCount: 2,
          peerFundLinkedFirmCount: 2,
          peerFundContactedFirmCount: 1,
          peerFundOutreachProfiledFirmCount: 1,
          peerFundOutreachUnavailableFirmCount: 1,
          peerFundUnmappedFirmCount: 0,
          matches: [
            { match: match(1), outreach: summary(1, true) },
            { match: match(2), outreach: null },
          ],
        }}
        onOpenCompany={() => undefined}
      />,
    );

    expect(html).toContain('100%');
    expect(html).toContain(
      'contacted among peer-fund firms with available outreach profiles',
    );
    expect(html).toContain('1 of 2 peer-fund linked firms unavailable');
    expect(html).toContain('Outreach and company profile unavailable');
    expect(html).not.toContain('Unknown — firm is not mapped to CRM');
  });
});
