import { readFileSync } from 'node:fs';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import {
  CompanyThirteenFContext,
  CompanyThirteenFLoadMore,
  createCompanyThirteenFRequestTracker,
} from 'src/front-components/company-thirteen-f.front-component';
import { resolveInstalledThirteenFPageLayoutId } from 'src/front-components/open-thirteen-f-list.front-component';
import { latestAvailableFirmPeriod } from 'src/front-components/thirteen-f-workspace/periods';
import { FirmHoldings } from 'src/front-components/thirteen-f-workspace/views';
import type {
  CompanyOutreachSummary,
  FirmDetail,
  FirmTargetSummary,
} from 'src/front-components/thirteen-f-workspace/types';

const legacyFirm: FirmDetail = {
  id: '00000001-0000-4000-8000-000000000000',
  legalName: 'Legacy RIA',
  cik: null,
  crmCompanyId: '00000002-0000-4000-8000-000000000000',
  latestAsOfDate: '2026-06-30',
  latestDateBasis: 'LEGACY_AS_OF_UNVERIFIED',
  latestReportPeriod: null,
  latestFiledAt: null,
  latestFormType: null,
  latestCoverage: 'PARTIAL',
  positionCount: 2,
  totalReportedValue: '500000',
  topHoldings: [],
  filingHistory: [
    {
      id: 'filing-legacy',
      reportPeriod: null,
      asOfDate: '2026-06-30',
      dateBasis: 'LEGACY_AS_OF_UNVERIFIED',
      filedAt: null,
      formType: null,
      coverage: 'PARTIAL',
      positionCount: 2,
      totalReportedValue: '500000',
    },
  ],
};

const outreach: CompanyOutreachSummary = {
  companyId: '00000002-0000-4000-8000-000000000000',
  profile: {
    name: 'Legacy RIA',
    firmType: 'RIA',
    assetsUnderManagement: '$3B',
    employees: 50,
    totalAccounts: '2,000',
    investmentAdviserRepresentatives: '30',
  },
  contacted: true,
  lastContactedAt: '2026-11-20T00:00:00.000Z',
  totalCount: 4,
  internalCount: 2,
  externalCount: 1,
  unassignedCount: 1,
  methodCounts: {
    phoneCall: 1,
    email: 2,
    linkedin: 1,
    meeting: 0,
    other: 0,
  },
};

const target: FirmTargetSummary = {
  targetTicker: 'CHYG',
  mappingSetVersion: '2026-12-03.1',
  mappingMode: 'NORMALIZED_DICTIONARY',
  asOfDate: '2026-06-30',
  dateBasis: 'LEGACY_AS_OF_UNVERIFIED',
  coverage: 'PARTIAL',
  comparableAssets: [
    {
      securityId: '00000003-0000-4000-8000-000000000000',
      ticker: 'SHYG',
      issuerName: 'Comparable fund',
      sharesOrPrincipal: '1000',
      reportedValue: '50000',
      reportedValueUnit: 'USD',
      portfolioPercent: '2.5',
      ownershipPercent: '0.1',
      mappingRelationship: 'PEER_FUND',
      mappingSource: 'CURATED',
      mappingRank: 1,
      mappingConfidence: '0.95',
      mappingWeightPercent: null,
      mappingRationale: 'Reviewed high-yield peer',
    },
  ],
  distinctComparableAssets: 1,
  comparableExposurePercent: '2.5',
  positionCount: 2,
  totalReportedValue: '500000',
};

const companySource = readFileSync(
  new URL(
    '../front-components/company-thirteen-f.front-component.tsx',
    import.meta.url,
  ),
  'utf8',
);

describe('company 13F experience', () => {
  it('falls back to the newest legacy period only when no SEC period exists', () => {
    expect(latestAvailableFirmPeriod(legacyFirm.filingHistory)).toEqual({
      asOfDate: '2026-06-30',
      dateBasis: 'LEGACY_AS_OF_UNVERIFIED',
    });
    expect(
      latestAvailableFirmPeriod([
        ...legacyFirm.filingHistory,
        {
          ...legacyFirm.filingHistory[0]!,
          id: 'sec',
          asOfDate: '2026-03-31',
          reportPeriod: '2026-03-31',
          dateBasis: 'SEC_REPORT_PERIOD',
        },
      ]),
    ).toEqual({ asOfDate: '2026-03-31', dateBasis: 'SEC_REPORT_PERIOD' });
  });

  it('renders legacy holdings honestly without a side-panel-only close control', () => {
    const html = renderToStaticMarkup(
      <FirmHoldings
        firm={legacyFirm}
        holdings={[]}
        totalCount={2}
        totalReportedValue="500000"
        asOfDate="2026-06-30"
        dateBasis="LEGACY_AS_OF_UNVERIFIED"
      />,
    );

    expect(html).toContain('Holdings as of Jun 30, 2026');
    expect(html).toContain('Legacy source date is unverified');
    expect(html).not.toContain('applicable SEC filing accessions');
    expect(html).not.toContain('← Close');
  });

  it('shows company size, outreach ownership/methods, and relevant Corgi funds', () => {
    const html = renderToStaticMarkup(
      <CompanyThirteenFContext outreach={outreach} targets={[target]} />,
    );

    expect(html).toContain('$3B');
    expect(html).toContain('50 employees');
    expect(html).toContain('Last contacted Nov 20, 2026');
    expect(html).toContain('Internal 2 · External 1 · Unassigned 1');
    expect(html).toContain('Email 2 · Phone 1 · LinkedIn 1');
    expect(html).toContain('CHYG');
    expect(html).toContain('SHYG');
    expect(html).toContain('2.5%');
    expect(html).toContain('Peer fund');
    expect(html).toContain('Curated · Confidence 95% · Rank 1');
    expect(html).toContain('Dictionary 2026-12-03.1');
    expect(html).toContain('Showing 1 of 1 relevant funds');
    expect(html).toContain('aria-label="Filter by Corgi fund ticker"');
    expect(html).toContain('aria-label="Filter by relationship type"');
    expect(html).toContain('aria-label="Sort relevant funds by"');
    expect(html).toContain(
      'aria-label="Relevant fund sort direction: descending"',
    );
    expect(html).toContain('Peer exposure');
  });

  it('labels a reference asset as a reference rather than a peer fund', () => {
    const referenceTarget: FirmTargetSummary = {
      ...target,
      targetTicker: 'ICEE',
      comparableAssets: [
        {
          ...target.comparableAssets[0]!,
          ticker: 'KWH',
          mappingRelationship: 'REFERENCE_ASSET',
          mappingConfidence: '0.9',
          mappingRationale:
            'Relevant power-infrastructure input, explicitly not a data-center peer fund',
        },
      ],
    };
    const html = renderToStaticMarkup(
      <CompanyThirteenFContext
        outreach={outreach}
        targets={[referenceTarget]}
      />,
    );

    expect(html).toContain('Reference asset');
    expect(html).not.toContain('<strong>Peer fund</strong>');
    expect(html).toContain('Relevant power-infrastructure input');
    expect(html).toContain('Exposure 2.5%');
  });

  it('resolves the installed standalone page ID instead of navigating with the universal ID', async () => {
    await expect(
      resolveInstalledThirteenFPageLayoutId(async () => [
        {
          id: 'installed-layout-id',
          universalIdentifier: '6404c75f-c713-4db1-965d-6cf54178a18f',
        },
      ]),
    ).resolves.toBe('installed-layout-id');
    await expect(
      resolveInstalledThirteenFPageLayoutId(async () => []),
    ).resolves.toBeNull();
  });

  it('invalidates company and holdings requests when the open company changes', () => {
    const tracker = createCompanyThirteenFRequestTracker();
    const firstCompanyRequest = tracker.reset();
    const firstPageRequest = tracker.startLoadMore('cursor-one');

    expect(firstPageRequest).not.toBeNull();
    expect(tracker.isCurrent(firstCompanyRequest)).toBe(true);
    expect(tracker.isLoadMoreCurrent(firstPageRequest!)).toBe(true);

    const secondCompanyRequest = tracker.reset();

    expect(tracker.isCurrent(firstCompanyRequest)).toBe(false);
    expect(tracker.isLoadMoreCurrent(firstPageRequest!)).toBe(false);
    expect(tracker.isCurrent(secondCompanyRequest)).toBe(true);
  });

  it('allows one load-more request at a time without stale cleanup clearing its successor', () => {
    const tracker = createCompanyThirteenFRequestTracker();
    tracker.reset();
    const firstPageRequest = tracker.startLoadMore('cursor-one');

    expect(firstPageRequest).not.toBeNull();
    expect(tracker.startLoadMore('cursor-one')).toBeNull();
    expect(tracker.finishLoadMore(firstPageRequest!)).toBe(true);

    const secondPageRequest = tracker.startLoadMore('cursor-two');

    expect(secondPageRequest).not.toBeNull();
    expect(tracker.finishLoadMore(firstPageRequest!)).toBe(false);
    expect(tracker.isLoadMoreCurrent(secondPageRequest!)).toBe(true);
    expect(tracker.finishLoadMore(secondPageRequest!)).toBe(true);
  });

  it('keeps loaded holdings visible and offers retry after load-more fails', () => {
    const html = renderToStaticMarkup(
      <CompanyThirteenFLoadMore
        hasNextPage
        loadingMore={false}
        holdingsCount={100}
        totalCount={200}
        error="Could not load more holdings. Try again."
        onLoadMore={() => undefined}
      />,
    );

    expect(html).toContain('Load more · 100 of 200');
    expect(html).toContain('Could not load more holdings. Try again.');
    expect(companySource).toMatch(
      /catch \{[\s\S]*setLoadMoreError\([\s\S]*finally/,
    );
    expect(companySource).not.toMatch(
      /catch \{[\s\S]{0,180}setStatus\('error'\)/,
    );
  });
});
