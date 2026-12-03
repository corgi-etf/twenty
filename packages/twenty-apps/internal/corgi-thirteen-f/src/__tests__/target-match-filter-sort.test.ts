import { describe, expect, it } from 'vitest';

import {
  DEFAULT_COMPANY_FUND_FILTERS,
  DEFAULT_COMPANY_FUND_SORT,
  DEFAULT_TARGET_MATCH_FILTERS,
  DEFAULT_TARGET_MATCH_SORT,
  deriveCompanyFundFilterOptions,
  deriveTargetMatchFilterOptions,
  filterAndSortCompanyFunds,
  filterAndSortTargetMatches,
  peerExposurePercent,
  type TargetMatchFilters,
  type TargetMatchSort,
} from 'src/front-components/thirteen-f-workspace/target-match-filter-sort';
import type {
  CompanyOutreachSummary,
  TargetFirmMatch,
  TargetIntelligence,
} from 'src/front-components/thirteen-f-workspace/types';

type MatchRow = TargetIntelligence['matches'][number];

const asset = (
  ticker: string,
  relationship: TargetFirmMatch['comparableAssets'][number]['mappingRelationship'],
  exposure: string | null,
): TargetFirmMatch['comparableAssets'][number] => ({
  securityId: `security-${ticker}-${relationship}`,
  ticker,
  issuerName: `${ticker} issuer`,
  sharesOrPrincipal: null,
  reportedValue: null,
  reportedValueUnit: 'USD',
  portfolioPercent: exposure,
  ownershipPercent: null,
  mappingRelationship: relationship,
  mappingSource: 'CURATED',
  mappingRank: 1,
  mappingConfidence: '0.9',
  mappingWeightPercent: null,
  mappingRationale: null,
});

const outreach = (
  companyId: string,
  patch: Partial<CompanyOutreachSummary> = {},
): CompanyOutreachSummary => ({
  companyId,
  profile: {
    name: companyId,
    firmType: 'RIA',
    assetsUnderManagement: '$2.5B',
    employees: 20,
    totalAccounts: '1,200',
    investmentAdviserRepresentatives: '15',
  },
  contacted: true,
  lastContactedAt: '2026-11-20T12:00:00.000Z',
  totalCount: 5,
  internalCount: 3,
  externalCount: 2,
  unassignedCount: 0,
  methodCounts: {
    phoneCall: 1,
    email: 2,
    linkedin: 0,
    meeting: 1,
    other: 0,
  },
  ...patch,
});

const row = (
  name: string,
  patch: Partial<TargetFirmMatch> = {},
  outreachSummary: CompanyOutreachSummary | null = outreach(`company-${name}`),
): MatchRow => ({
  match: {
    firmId: `firm-${name}`,
    legalName: name,
    cik: null,
    crmCompanyId: outreachSummary?.companyId ?? null,
    targetTicker: 'CHYG',
    mappingSetVersion: '2026-12-03.1',
    mappingMode: 'NORMALIZED_DICTIONARY',
    asOfDate: '2026-06-30',
    dateBasis: 'SEC_REPORT_PERIOD',
    coverage: 'FULL',
    comparableAssets: [asset('SHYG', 'PEER_FUND', '4')],
    distinctComparableAssets: 1,
    comparableExposurePercent: '4',
    positionCount: 100,
    totalReportedValue: '1000000',
    ...patch,
  },
  outreach: outreachSummary,
});

const filters = (patch: Partial<TargetMatchFilters>): TargetMatchFilters => ({
  ...DEFAULT_TARGET_MATCH_FILTERS,
  ...patch,
});

const sort = (patch: Partial<TargetMatchSort>): TargetMatchSort => ({
  ...DEFAULT_TARGET_MATCH_SORT,
  ...patch,
});

const names = (rows: MatchRow[]) => rows.map(({ match }) => match.legalName);

describe('target match filter and sort', () => {
  it('defaults to strongest peer exposure descending, not reported date', () => {
    const rows = [
      row('Newest low peer', {
        asOfDate: '2026-12-31',
        comparableAssets: [asset('LOW', 'PEER_FUND', '1')],
      }),
      row('Oldest high peer', {
        asOfDate: '2025-03-31',
        comparableAssets: [asset('HIGH', 'PEER_FUND', '9')],
      }),
      row('Reference only', {
        asOfDate: '2027-03-31',
        comparableAssets: [asset('REF', 'REFERENCE_ASSET', '50')],
        comparableExposurePercent: '50',
      }),
    ];

    expect(
      names(
        filterAndSortTargetMatches(
          rows,
          DEFAULT_TARGET_MATCH_FILTERS,
          DEFAULT_TARGET_MATCH_SORT,
        ),
      ),
    ).toEqual(['Oldest high peer', 'Newest low peer', 'Reference only']);
  });

  it('sums only known peer-fund exposure and returns null without a peer', () => {
    expect(
      peerExposurePercent(
        row('Mixed', {
          comparableAssets: [
            asset('PEER1', 'PEER_FUND', '2.5'),
            asset('PEER2', 'PEER_FUND', '1.5'),
            asset('REF', 'REFERENCE_ASSET', '99'),
          ],
        }).match,
      ),
    ).toBe(4);
    expect(
      peerExposurePercent(
        row('Reference', {
          comparableAssets: [asset('REF', 'REFERENCE_ASSET', '99')],
        }).match,
      ),
    ).toBeNull();
    expect(
      peerExposurePercent(
        row('Malformed peer', {
          comparableAssets: [
            asset('KNOWN', 'PEER_FUND', '2'),
            asset('BROKEN', 'PEER_FUND', 'not-a-number'),
          ],
        }).match,
      ),
    ).toBeNull();
  });

  it.each([
    ['contacted', ['Contacted']],
    ['uncontacted', ['Uncontacted']],
    ['unknown', ['Unknown mapped', 'Unknown unmapped']],
  ] as const)('filters outreach status %s', (status, expected) => {
    const rows = [
      row('Contacted'),
      row(
        'Uncontacted',
        {},
        outreach('company-uncontacted', {
          contacted: false,
          lastContactedAt: null,
          totalCount: 0,
        }),
      ),
      row('Unknown mapped', { crmCompanyId: 'company-missing' }, null),
      row('Unknown unmapped', { crmCompanyId: null }, null),
    ];

    expect(
      names(
        filterAndSortTargetMatches(
          rows,
          filters({ outreachStatuses: [status] }),
          DEFAULT_TARGET_MATCH_SORT,
        ),
      ).sort(),
    ).toEqual([...expected].sort());
  });

  it('filters CRM mapping, mapped tickers, relationships, and contact methods', () => {
    const mapped = row('Mapped', {
      comparableAssets: [
        asset('SHYG', 'PEER_FUND', '3'),
        asset('KWH', 'REFERENCE_ASSET', '2'),
      ],
    });
    const unmapped = row(
      'Unmapped',
      {
        crmCompanyId: null,
        comparableAssets: [asset('NVDA', 'PORTFOLIO_CONSTITUENT', '5')],
      },
      null,
    );
    const rows = [mapped, unmapped];

    expect(
      names(
        filterAndSortTargetMatches(
          rows,
          filters({ crmMapping: 'mapped' }),
          DEFAULT_TARGET_MATCH_SORT,
        ),
      ),
    ).toEqual(['Mapped']);
    expect(
      filterAndSortTargetMatches(
        rows,
        filters({
          mappedTickers: ['KWH'],
          relationships: ['PEER_FUND'],
        }),
        DEFAULT_TARGET_MATCH_SORT,
      ),
    ).toEqual([]);
    expect(
      names(
        filterAndSortTargetMatches(
          rows,
          filters({ crmMapping: 'unmapped' }),
          DEFAULT_TARGET_MATCH_SORT,
        ),
      ),
    ).toEqual(['Unmapped']);
    expect(
      names(
        filterAndSortTargetMatches(
          rows,
          filters({ mappedTickers: ['KWH', 'NVDA'] }),
          DEFAULT_TARGET_MATCH_SORT,
        ),
      ).sort(),
    ).toEqual(['Mapped', 'Unmapped']);
    expect(
      names(
        filterAndSortTargetMatches(
          rows,
          filters({ relationships: ['REFERENCE_ASSET'] }),
          DEFAULT_TARGET_MATCH_SORT,
        ),
      ),
    ).toEqual(['Mapped']);
    expect(
      names(
        filterAndSortTargetMatches(
          rows,
          filters({ contactMethods: ['meeting'] }),
          DEFAULT_TARGET_MATCH_SORT,
        ),
      ),
    ).toEqual(['Mapped']);
  });

  it.each([
    ['peerExposureMin', '5', 'High peer'],
    ['mappedExposureMax', '5', 'Low mapped'],
    ['portfolioValueMin', '1500000', 'Large portfolio'],
    ['aumMin', '3B', 'Large AUM'],
    ['positionsMax', '75', 'Few positions'],
    ['totalContactsMin', '8', 'Many contacts'],
  ] as const)('applies the %s numeric range', (field, value, expected) => {
    const low = row(
      field === 'positionsMax' ? 'Few positions' : 'Low mapped',
      {
        comparableAssets: [asset('LOW', 'PEER_FUND', '2')],
        comparableExposurePercent: '3',
        totalReportedValue: '1000000',
        positionCount: 50,
      },
      outreach('company-low', {
        profile: {
          ...outreach('x').profile,
          assetsUnderManagement: '$2B',
        },
        totalCount: 2,
      }),
    );
    const high = row(
      field === 'totalContactsMin'
        ? 'Many contacts'
        : field === 'aumMin'
          ? 'Large AUM'
          : field === 'portfolioValueMin'
            ? 'Large portfolio'
            : 'High peer',
      {
        comparableAssets: [asset('HIGH', 'PEER_FUND', '8')],
        comparableExposurePercent: '12',
        totalReportedValue: '2000000',
        positionCount: 150,
      },
      outreach('company-high', {
        profile: {
          ...outreach('x').profile,
          assetsUnderManagement: '$4B',
        },
        totalCount: 9,
      }),
    );

    expect(
      names(
        filterAndSortTargetMatches(
          [low, high],
          filters({ [field]: value }),
          DEFAULT_TARGET_MATCH_SORT,
        ),
      ),
    ).toEqual([expected]);
  });

  it('applies inclusive minimum and maximum values', () => {
    expect(
      names(
        filterAndSortTargetMatches(
          [row('Boundary')],
          filters({ peerExposureMin: '4', peerExposureMax: '4' }),
          DEFAULT_TARGET_MATCH_SORT,
        ),
      ),
    ).toEqual(['Boundary']);
  });

  it.each([
    { peerExposureMin: 'nope' },
    { mappedExposureMax: '1..2' },
    { portfolioValueMin: '$-4' },
    { aumMax: 'NaN' },
    { positionsMin: '1.5' },
    { totalContactsMax: '-1' },
    { peerExposureMin: '10', peerExposureMax: '5' },
  ])('fails closed for invalid numeric constraints: %j', (patch) => {
    expect(
      filterAndSortTargetMatches(
        [row('Should be excluded')],
        filters(patch),
        DEFAULT_TARGET_MATCH_SORT,
      ),
    ).toEqual([]);
  });

  it('excludes unknown and malformed row values when a matching range is active', () => {
    const malformed = row('Malformed', {
      comparableAssets: [asset('BROKEN', 'PEER_FUND', 'bad')],
      comparableExposurePercent: 'bad',
      totalReportedValue: null,
      positionCount: Number.NaN,
    });
    malformed.outreach = outreach('company-malformed', {
      profile: {
        ...outreach('x').profile,
        assetsUnderManagement: 'lots',
      },
      totalCount: Number.NaN,
    });
    for (const active of [
      { peerExposureMin: '0' },
      { mappedExposureMin: '0' },
      { portfolioValueMin: '0' },
      { aumMin: '0' },
      { positionsMin: '0' },
      { totalContactsMin: '0' },
    ]) {
      expect(
        filterAndSortTargetMatches(
          [malformed],
          filters(active),
          DEFAULT_TARGET_MATCH_SORT,
        ),
      ).toEqual([]);
    }
  });

  it('filters inclusive last-contacted dates and fails closed on invalid dates', () => {
    const november = row('November');
    const december = row(
      'December',
      {},
      outreach('company-december', {
        lastContactedAt: '2026-12-02T20:15:00.000Z',
      }),
    );
    const never = row(
      'Never',
      {},
      outreach('company-never', {
        contacted: false,
        lastContactedAt: null,
      }),
    );

    expect(
      names(
        filterAndSortTargetMatches(
          [november, december, never],
          filters({
            lastContactedFrom: '2026-12-02',
            lastContactedTo: '2026-12-02',
          }),
          DEFAULT_TARGET_MATCH_SORT,
        ),
      ),
    ).toEqual(['December']);
    expect(
      names(
        filterAndSortTargetMatches(
          [
            row(
              'Offset timestamp',
              {},
              outreach('company-offset', {
                lastContactedAt: '2026-12-02T23:30:00-05:00',
              }),
            ),
          ],
          filters({
            lastContactedFrom: '2026-12-03',
            lastContactedTo: '2026-12-03',
          }),
          DEFAULT_TARGET_MATCH_SORT,
        ),
      ),
    ).toEqual(['Offset timestamp']);
    expect(
      filterAndSortTargetMatches(
        [november],
        filters({ lastContactedFrom: '2026-02-30' }),
        DEFAULT_TARGET_MATCH_SORT,
      ),
    ).toEqual([]);
    expect(
      filterAndSortTargetMatches(
        [november],
        filters({
          lastContactedFrom: '2026-12-02',
          lastContactedTo: '2026-11-01',
        }),
        DEFAULT_TARGET_MATCH_SORT,
      ),
    ).toEqual([]);
    expect(
      filterAndSortTargetMatches(
        [
          row(
            'Impossible source date',
            {},
            outreach('company-impossible-date', {
              lastContactedAt: '2026-02-30T12:00:00.000Z',
            }),
          ),
        ],
        filters({
          lastContactedFrom: '2026-02-01',
          lastContactedTo: '2026-03-31',
        }),
        DEFAULT_TARGET_MATCH_SORT,
      ),
    ).toEqual([]);
  });

  it.each([
    ['peer_exposure', ['Bravo', 'Alpha']],
    ['mapped_exposure', ['Bravo', 'Alpha']],
    ['portfolio_value', ['Bravo', 'Alpha']],
    ['aum', ['Bravo', 'Alpha']],
    ['contact_recency', ['Bravo', 'Alpha']],
    ['total_contacts', ['Bravo', 'Alpha']],
    ['distinct_mapped_assets', ['Bravo', 'Alpha']],
    ['positions', ['Bravo', 'Alpha']],
    ['firm_name', ['Bravo', 'Alpha']],
  ] as const)(
    'sorts %s in both directions with nulls last',
    (field, descending) => {
      const alpha = row(
        'Alpha',
        {
          comparableAssets: [asset('ALPHA', 'PEER_FUND', '1')],
          comparableExposurePercent: '1',
          totalReportedValue: '100',
          distinctComparableAssets: 1,
          positionCount: 1,
        },
        outreach('company-alpha', {
          profile: { ...outreach('x').profile, assetsUnderManagement: '$1M' },
          lastContactedAt: '2026-01-01T00:00:00.000Z',
          totalCount: 1,
        }),
      );
      const bravo = row(
        'Bravo',
        {
          comparableAssets: [asset('BRAVO', 'PEER_FUND', '2')],
          comparableExposurePercent: '2',
          totalReportedValue: '200',
          distinctComparableAssets: 2,
          positionCount: 2,
        },
        outreach('company-bravo', {
          profile: { ...outreach('x').profile, assetsUnderManagement: '$2M' },
          lastContactedAt: '2026-02-01T00:00:00.000Z',
          totalCount: 2,
        }),
      );
      const unknown = row(
        'Unknown',
        {
          comparableAssets: [asset('UNKNOWN', 'REFERENCE_ASSET', null)],
          comparableExposurePercent: null,
          totalReportedValue: null,
          distinctComparableAssets: Number.NaN,
          positionCount: Number.NaN,
        },
        null,
      );
      const rows = [alpha, unknown, bravo];

      const desc = names(
        filterAndSortTargetMatches(
          rows,
          DEFAULT_TARGET_MATCH_FILTERS,
          sort({ field, direction: 'desc' }),
        ),
      );
      const asc = names(
        filterAndSortTargetMatches(
          rows,
          DEFAULT_TARGET_MATCH_FILTERS,
          sort({ field, direction: 'asc' }),
        ),
      );

      if (field === 'firm_name') {
        expect(desc).toEqual(['Unknown', ...descending]);
        expect(asc).toEqual(['Alpha', 'Bravo', 'Unknown']);
      } else {
        expect(desc).toEqual([...descending, 'Unknown']);
        expect(asc).toEqual(['Alpha', 'Bravo', 'Unknown']);
      }
    },
  );

  it('sorts contact recency by the instant represented by Z or an offset', () => {
    const newerOffset = row(
      'Newer offset',
      {},
      outreach('company-newer-offset', {
        lastContactedAt: '2026-12-02T23:30:00-05:00',
      }),
    );
    const olderZulu = row(
      'Older Zulu',
      {},
      outreach('company-older-zulu', {
        lastContactedAt: '2026-12-03T03:00:00.000Z',
      }),
    );
    const impossible = row(
      'Impossible',
      {},
      outreach('company-impossible', {
        lastContactedAt: '2026-02-30T12:00:00+05:00',
      }),
    );

    expect(
      names(
        filterAndSortTargetMatches(
          [olderZulu, impossible, newerOffset],
          DEFAULT_TARGET_MATCH_FILTERS,
          { field: 'contact_recency', direction: 'desc' },
        ),
      ),
    ).toEqual(['Newer offset', 'Older Zulu', 'Impossible']);
  });

  it('derives sorted unique options from the full result set', () => {
    const rows = [
      row('Mixed', {
        comparableAssets: [
          asset('shyg', 'PEER_FUND', '2'),
          asset('KWH', 'REFERENCE_ASSET', '1'),
        ],
      }),
      row(
        'Constituent',
        { comparableAssets: [asset('NVDA', 'PORTFOLIO_CONSTITUENT', '3')] },
        outreach('company-constituent', {
          methodCounts: {
            phoneCall: 0,
            email: 0,
            linkedin: 1,
            meeting: 0,
            other: 1,
          },
        }),
      ),
    ];

    expect(deriveTargetMatchFilterOptions(rows)).toEqual({
      mappedTickers: ['KWH', 'NVDA', 'SHYG'],
      relationships: ['PEER_FUND', 'REFERENCE_ASSET', 'PORTFOLIO_CONSTITUENT'],
      contactMethods: ['email', 'phoneCall', 'linkedin', 'meeting', 'other'],
    });
  });

  it('does not mutate source rows while filtering or sorting', () => {
    const rows = [row('Zulu'), row('Alpha')];
    const original = [...rows];

    filterAndSortTargetMatches(
      rows,
      DEFAULT_TARGET_MATCH_FILTERS,
      DEFAULT_TARGET_MATCH_SORT,
    );

    expect(rows).toEqual(original);
  });
});

describe('company relevant fund filter and sort', () => {
  const target = (
    ticker: string,
    exposure: string,
    relationship: TargetFirmMatch['comparableAssets'][number]['mappingRelationship'],
  ) => ({
    ...row(ticker).match,
    targetTicker: ticker,
    comparableAssets: [asset(`${ticker}-ASSET`, relationship, exposure)],
    comparableExposurePercent: exposure,
  });

  it('filters target ticker and relationship and defaults to exposure descending', () => {
    const targets = [
      target('CHYG', '2', 'PEER_FUND'),
      target('GPTZ', '8', 'PORTFOLIO_CONSTITUENT'),
      target('MUSH', '4', 'REFERENCE_ASSET'),
    ];

    expect(
      filterAndSortCompanyFunds(
        targets,
        DEFAULT_COMPANY_FUND_FILTERS,
        DEFAULT_COMPANY_FUND_SORT,
      ).map(({ targetTicker }) => targetTicker),
    ).toEqual(['GPTZ', 'MUSH', 'CHYG']);
    expect(
      filterAndSortCompanyFunds(
        targets,
        { targetTickers: ['CHYG', 'MUSH'], relationships: ['PEER_FUND'] },
        DEFAULT_COMPANY_FUND_SORT,
      ).map(({ targetTicker }) => targetTicker),
    ).toEqual(['CHYG']);
  });

  it('sorts company funds by target ticker, mapped exposure, or peer exposure', () => {
    const targets = [
      target('CHYG', '2', 'PEER_FUND'),
      target('GPTZ', '8', 'PORTFOLIO_CONSTITUENT'),
      target('MUSH', '4', 'PEER_FUND'),
    ];
    expect(
      filterAndSortCompanyFunds(targets, DEFAULT_COMPANY_FUND_FILTERS, {
        field: 'target_ticker',
        direction: 'asc',
      }).map(({ targetTicker }) => targetTicker),
    ).toEqual(['CHYG', 'GPTZ', 'MUSH']);
    expect(
      filterAndSortCompanyFunds(targets, DEFAULT_COMPANY_FUND_FILTERS, {
        field: 'peer_exposure',
        direction: 'desc',
      }).map(({ targetTicker }) => targetTicker),
    ).toEqual(['MUSH', 'CHYG', 'GPTZ']);
  });

  it('derives company fund options from the full target list', () => {
    expect(
      deriveCompanyFundFilterOptions([
        target('GPTZ', '8', 'PORTFOLIO_CONSTITUENT'),
        target('CHYG', '2', 'PEER_FUND'),
      ]),
    ).toEqual({
      targetTickers: ['CHYG', 'GPTZ'],
      relationships: ['PEER_FUND', 'PORTFOLIO_CONSTITUENT'],
    });
  });
});
