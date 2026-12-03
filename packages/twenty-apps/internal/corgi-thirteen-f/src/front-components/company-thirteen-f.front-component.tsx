import { useEffect, useMemo, useRef, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { useRecordId } from 'twenty-sdk/front-component';

import { COMPANY_THIRTEEN_F_FRONT_COMPONENT_ID } from 'src/constants/universal-identifiers';
import { callThirteenFRoute } from 'src/front-components/thirteen-f-workspace/client';
import { callCompanyOutreachSummaries } from 'src/front-components/thirteen-f-workspace/company-outreach-client';
import {
  formatCount,
  formatDate,
  formatMoney,
  formatPercent,
} from 'src/front-components/thirteen-f-workspace/format';
import { latestAvailableFirmPeriod } from 'src/front-components/thirteen-f-workspace/periods';
import { parseFirmTargets } from 'src/front-components/thirteen-f-workspace/target-mapping-contract';
import { TargetMappedAssets } from 'src/front-components/thirteen-f-workspace/target-mapped-assets';
import {
  DEFAULT_COMPANY_FUND_FILTERS,
  DEFAULT_COMPANY_FUND_SORT,
  deriveCompanyFundFilterOptions,
  filterAndSortCompanyFunds,
  peerExposurePercent,
  type CompanyFundFilters,
  type CompanyFundSort,
  type CompanyFundSortField,
} from 'src/front-components/thirteen-f-workspace/target-match-filter-sort';
import type {
  CompanyOutreachSummary,
  CompanySummary,
  FirmDetail,
  FirmTargetSummary,
  Holding,
  HoldingsPageEnvelope,
  PeriodOption,
} from 'src/front-components/thirteen-f-workspace/types';
import { FirmHoldings } from 'src/front-components/thirteen-f-workspace/views';

const STYLES = {
  panel: {
    boxSizing: 'border-box',
    minWidth: 0,
    padding: 16,
    fontFamily:
      'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  status: { color: '#667085', fontSize: 13, padding: 16 },
  error: {
    color: '#B42318',
    background: '#FEF3F2',
    border: '1px solid #FDA29B',
    borderRadius: 8,
    padding: 12,
    fontSize: 13,
  },
  loadMore: {
    display: 'block',
    margin: '14px auto 0',
    border: '1px solid #D0D5DD',
    borderRadius: 8,
    background: '#FFFFFF',
    color: '#344054',
    padding: '8px 14px',
    cursor: 'pointer',
    fontSize: 12,
  },
  context: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    marginBottom: 16,
  },
  summaryGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: 10,
  },
  card: {
    border: '1px solid #E4E7EC',
    borderRadius: 10,
    background: '#F8FAFC',
    padding: 14,
    color: '#141414',
    fontSize: 12,
    lineHeight: 1.6,
  },
  heading: { margin: 0, color: '#141414', fontSize: 15 },
  muted: { color: '#667085', fontSize: 12 },
  tableWrap: {
    overflowX: 'auto',
    border: '1px solid #E4E7EC',
    borderRadius: 10,
  },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 12 },
  th: {
    padding: '9px 11px',
    color: '#667085',
    background: '#F8FAFC',
    borderBottom: '1px solid #E4E7EC',
    textAlign: 'left',
    fontWeight: 600,
  },
  td: {
    padding: '10px 11px',
    borderBottom: '1px solid #E4E7EC',
    verticalAlign: 'top',
  },
  controls: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'end',
    gap: 8,
    padding: 10,
    border: '1px solid #E4E7EC',
    borderRadius: 8,
    background: '#F8FAFC',
  },
  label: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    minWidth: 150,
    color: '#475467',
    fontSize: 11,
    fontWeight: 600,
  },
  input: {
    minHeight: 32,
    padding: '5px 7px',
    border: '1px solid #D0D5DD',
    borderRadius: 6,
    background: '#FFFFFF',
    color: '#141414',
    font: 'inherit',
    fontWeight: 400,
  },
  button: {
    minHeight: 32,
    padding: '5px 9px',
    border: '1px solid #D0D5DD',
    borderRadius: 6,
    background: '#FFFFFF',
    color: '#344054',
    cursor: 'pointer',
    font: 'inherit',
    fontSize: 11,
    fontWeight: 650,
  },
} as const;

const methodSummary = (outreach: CompanyOutreachSummary) => {
  const values = [
    ['Email', outreach.methodCounts.email],
    ['Phone', outreach.methodCounts.phoneCall],
    ['LinkedIn', outreach.methodCounts.linkedin],
    ['Meeting', outreach.methodCounts.meeting],
    ['Other', outreach.methodCounts.other],
  ] as const;
  const used = values
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${label} ${count}`);
  return used.length > 0 ? used.join(' · ') : 'No methods logged';
};

type CompanyThirteenFLoadMoreRequest = {
  generation: number;
  key: string;
};

export const createCompanyThirteenFRequestTracker = () => {
  let generation = 0;
  let loadMoreRequest: CompanyThirteenFLoadMoreRequest | null = null;

  const isLoadMoreCurrent = (request: CompanyThirteenFLoadMoreRequest) =>
    request.generation === generation &&
    request.generation === loadMoreRequest?.generation &&
    request.key === loadMoreRequest.key;

  return {
    reset: () => {
      generation += 1;
      loadMoreRequest = null;
      return generation;
    },
    isCurrent: (requestGeneration: number) => requestGeneration === generation,
    startLoadMore: (key: string): CompanyThirteenFLoadMoreRequest | null => {
      if (loadMoreRequest) return null;
      loadMoreRequest = { generation, key };
      return loadMoreRequest;
    },
    isLoadMoreCurrent,
    finishLoadMore: (request: CompanyThirteenFLoadMoreRequest) => {
      if (!isLoadMoreCurrent(request)) return false;
      loadMoreRequest = null;
      return true;
    },
  };
};

const RELATIONSHIP_LABELS = {
  PEER_FUND: 'Peer fund',
  REFERENCE_ASSET: 'Reference asset',
  PORTFOLIO_CONSTITUENT: 'Portfolio constituent',
  SELF_FUND: 'Self',
} as const;

const CompanyFundControls = ({
  filters,
  sort,
  targetTickers,
  relationships,
  filteredCount,
  totalCount,
  onFiltersChange,
  onSortChange,
  onReset,
}: {
  filters: CompanyFundFilters;
  sort: CompanyFundSort;
  targetTickers: string[];
  relationships: CompanyFundFilters['relationships'];
  filteredCount: number;
  totalCount: number;
  onFiltersChange(filters: CompanyFundFilters): void;
  onSortChange(sort: CompanyFundSort): void;
  onReset(): void;
}) => (
  <div style={STYLES.controls} aria-label="Filter and sort relevant funds">
    <div style={STYLES.muted} aria-live="polite">
      Showing {filteredCount} of {totalCount} relevant funds
    </div>
    <label style={STYLES.label}>
      <span>Corgi fund ticker</span>
      <select
        aria-label="Filter by Corgi fund ticker"
        value={filters.targetTickers[0] ?? ''}
        onChange={(event) =>
          onFiltersChange({
            ...filters,
            targetTickers: event.target.value ? [event.target.value] : [],
          })
        }
        style={STYLES.input}
      >
        <option value="">All Corgi funds</option>
        {targetTickers.map((ticker) => (
          <option key={ticker} value={ticker}>
            {ticker}
          </option>
        ))}
      </select>
    </label>
    <label style={STYLES.label}>
      <span>Relationship type</span>
      <select
        aria-label="Filter by relationship type"
        value={filters.relationships[0] ?? ''}
        onChange={(event) =>
          onFiltersChange({
            ...filters,
            relationships: event.target.value
              ? [
                  event.target
                    .value as CompanyFundFilters['relationships'][number],
                ]
              : [],
          })
        }
        style={STYLES.input}
      >
        <option value="">All relationships</option>
        {relationships.map((relationship) => (
          <option key={relationship} value={relationship}>
            {RELATIONSHIP_LABELS[relationship]}
          </option>
        ))}
      </select>
    </label>
    <label style={STYLES.label}>
      <span>Sort relevant funds by</span>
      <select
        aria-label="Sort relevant funds by"
        value={sort.field}
        onChange={(event) =>
          onSortChange({
            ...sort,
            field: event.target.value as CompanyFundSortField,
          })
        }
        style={STYLES.input}
      >
        <option value="mapped_exposure">Mapped exposure</option>
        <option value="peer_exposure">Peer exposure</option>
        <option value="target_ticker">Corgi fund ticker</option>
      </select>
    </label>
    <button
      type="button"
      style={STYLES.button}
      aria-label={`Relevant fund sort direction: ${sort.direction === 'desc' ? 'descending' : 'ascending'}`}
      onClick={() =>
        onSortChange({
          ...sort,
          direction: sort.direction === 'desc' ? 'asc' : 'desc',
        })
      }
    >
      {sort.direction === 'desc' ? 'Descending' : 'Ascending'}
    </button>
    <button type="button" style={STYLES.button} onClick={onReset}>
      Reset fund view
    </button>
  </div>
);

export const CompanyThirteenFContext = ({
  outreach,
  targets,
}: {
  outreach: CompanyOutreachSummary | null;
  targets: FirmTargetSummary[];
}) => {
  const [fundFilters, setFundFilters] = useState(DEFAULT_COMPANY_FUND_FILTERS);
  const [fundSort, setFundSort] = useState(DEFAULT_COMPANY_FUND_SORT);
  const options = useMemo(
    () => deriveCompanyFundFilterOptions(targets),
    [targets],
  );
  const filteredTargets = useMemo(
    () => filterAndSortCompanyFunds(targets, fundFilters, fundSort),
    [fundFilters, fundSort, targets],
  );
  const resetFundView = () => {
    setFundFilters(DEFAULT_COMPANY_FUND_FILTERS);
    setFundSort(DEFAULT_COMPANY_FUND_SORT);
  };

  return (
    <section style={STYLES.context} aria-label="Company 13F intelligence">
      <div style={STYLES.summaryGrid}>
        <div style={STYLES.card}>
          <strong>Company size</strong>
          {outreach ? (
            <>
              <div>{outreach.profile.firmType ?? 'Firm type unavailable'}</div>
              <div>AUM {outreach.profile.assetsUnderManagement ?? '—'}</div>
              <div>{outreach.profile.employees ?? '—'} employees</div>
              <div>{outreach.profile.totalAccounts ?? '—'} accounts</div>
              <div>
                {outreach.profile.investmentAdviserRepresentatives ?? '—'} IARs
              </div>
            </>
          ) : (
            <div style={STYLES.muted}>Company profile unavailable.</div>
          )}
        </div>
        <div style={STYLES.card}>
          <strong>Contact history</strong>
          {outreach ? (
            <>
              <div>
                {outreach.contacted
                  ? `Last contacted ${formatDate(outreach.lastContactedAt)}`
                  : 'Not contacted'}
              </div>
              <div>
                Internal {outreach.internalCount} · External{' '}
                {outreach.externalCount} · Unassigned {outreach.unassignedCount}
              </div>
              <div>{methodSummary(outreach)}</div>
              <div>{formatCount(outreach.totalCount)} total activities</div>
            </>
          ) : (
            <div style={STYLES.muted}>Contact history unavailable.</div>
          )}
        </div>
      </div>
      <h3 style={STYLES.heading}>Relevant Corgi funds</h3>
      {targets.length === 0 ? (
        <div style={STYLES.muted}>
          No Corgi target funds map to this firm’s holdings.
        </div>
      ) : (
        <>
          <CompanyFundControls
            filters={fundFilters}
            sort={fundSort}
            targetTickers={options.targetTickers}
            relationships={options.relationships}
            filteredCount={filteredTargets.length}
            totalCount={targets.length}
            onFiltersChange={setFundFilters}
            onSortChange={setFundSort}
            onReset={resetFundView}
          />
          {filteredTargets.length === 0 ? (
            <div style={STYLES.status} role="status">
              No relevant Corgi funds meet these filters.
            </div>
          ) : (
            <div style={STYLES.tableWrap}>
              <table
                style={STYLES.table}
                aria-label="Relevant Corgi target funds"
              >
                <thead>
                  <tr>
                    <th scope="col" style={STYLES.th}>
                      Corgi fund
                    </th>
                    <th scope="col" style={STYLES.th}>
                      Mapped assets
                    </th>
                    <th scope="col" style={STYLES.th}>
                      Peer exposure
                    </th>
                    <th scope="col" style={STYLES.th}>
                      Mapped exposure
                    </th>
                    <th scope="col" style={STYLES.th}>
                      Portfolio
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTargets.map((target) => (
                    <tr key={target.targetTicker}>
                      <td style={STYLES.td}>
                        <strong>{target.targetTicker}</strong>
                        <div style={STYLES.muted}>
                          {formatDate(target.asOfDate)}
                        </div>
                      </td>
                      <td style={STYLES.td}>
                        <TargetMappedAssets target={target} />
                        <div style={STYLES.muted}>
                          {formatCount(target.distinctComparableAssets)}{' '}
                          distinct mapped assets
                        </div>
                      </td>
                      <td style={STYLES.td}>
                        {formatPercent(
                          peerExposurePercent(target) === null
                            ? null
                            : String(peerExposurePercent(target)),
                        )}
                      </td>
                      <td style={STYLES.td}>
                        {formatPercent(target.comparableExposurePercent)}
                      </td>
                      <td style={STYLES.td}>
                        {formatMoney(target.totalReportedValue)}
                        <div style={STYLES.muted}>
                          {formatCount(target.positionCount)} positions
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
};

export const CompanyThirteenFLoadMore = ({
  hasNextPage,
  loadingMore,
  holdingsCount,
  totalCount,
  error,
  onLoadMore,
}: {
  hasNextPage: boolean;
  loadingMore: boolean;
  holdingsCount: number;
  totalCount: number;
  error: string | null;
  onLoadMore: () => void | Promise<void>;
}) => (
  <>
    {hasNextPage ? (
      <button
        type="button"
        style={STYLES.loadMore}
        disabled={loadingMore}
        aria-busy={loadingMore}
        onClick={onLoadMore}
      >
        {loadingMore
          ? 'Loading…'
          : `Load more · ${formatCount(holdingsCount)} of ${formatCount(totalCount)}`}
      </button>
    ) : null}
    {error ? (
      <div style={STYLES.error} role="alert">
        {error}
      </div>
    ) : null}
  </>
);

export const CompanyThirteenF = () => {
  const companyId = useRecordId();
  const requestTracker = useRef(createCompanyThirteenFRequestTracker());
  const [firm, setFirm] = useState<FirmDetail | null>(null);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<
    PeriodOption | undefined
  >();
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [hasNextPage, setHasNextPage] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [totalReportedValue, setTotalReportedValue] = useState<string | null>(
    null,
  );
  const [targets, setTargets] = useState<FirmTargetSummary[]>([]);
  const [outreach, setOutreach] = useState<CompanyOutreachSummary | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'missing' | 'no-sec' | 'error'
  >('loading');

  useEffect(() => {
    const requestGeneration = requestTracker.current.reset();
    setFirm(null);
    setHoldings([]);
    setSelectedPeriod(undefined);
    setNextCursor(undefined);
    setHasNextPage(false);
    setTotalCount(0);
    setTotalReportedValue(null);
    setTargets([]);
    setOutreach(null);
    setLoadingMore(false);
    setLoadMoreError(null);

    if (!companyId) {
      setStatus('missing');
      return;
    }
    setStatus('loading');
    callThirteenFRoute<CompanySummary>({ action: 'company', companyId })
      .then(async (companySummary) => {
        if (!requestTracker.current.isCurrent(requestGeneration)) return;
        if (!companySummary) {
          setStatus('missing');
          return;
        }
        const firmResult = await callThirteenFRoute<FirmDetail>({
          action: 'firm',
          firmId: companySummary.thirteenFFirmId,
        });
        if (!requestTracker.current.isCurrent(requestGeneration)) return;
        const period = latestAvailableFirmPeriod(firmResult.filingHistory);
        if (!period) {
          setStatus('no-sec');
          return;
        }
        const [holdingsResult, targetResult, outreachResult] =
          await Promise.all([
            callThirteenFRoute<HoldingsPageEnvelope>({
              action: 'holdings',
              firmId: companySummary.thirteenFFirmId,
              asOfDate: period.asOfDate,
              dateBasis: period.dateBasis,
              limit: 100,
              order: 'value_desc',
            }),
            callThirteenFRoute<unknown>({
              action: 'firmTargets',
              firmId: companySummary.thirteenFFirmId,
            }).then(parseFirmTargets),
            callCompanyOutreachSummaries([companyId]).catch(() => []),
          ]);
        if (!requestTracker.current.isCurrent(requestGeneration)) return;
        setFirm(firmResult);
        setSelectedPeriod(period);
        setHoldings(holdingsResult.items);
        setTotalCount(holdingsResult.totalCount);
        setTotalReportedValue(holdingsResult.totalReportedValue);
        setTargets(targetResult);
        setOutreach(outreachResult[0] ?? null);
        setNextCursor(holdingsResult.pageInfo.endCursor ?? undefined);
        setHasNextPage(Boolean(holdingsResult.pageInfo.hasNextPage));
        setStatus('ready');
      })
      .catch(() => {
        if (requestTracker.current.isCurrent(requestGeneration)) {
          setStatus('error');
        }
      });
    return () => {
      if (requestTracker.current.isCurrent(requestGeneration)) {
        requestTracker.current.reset();
      }
    };
  }, [companyId]);

  const loadMore = async () => {
    if (!firm || !selectedPeriod || !nextCursor || !hasNextPage || loadingMore)
      return;
    const request = requestTracker.current.startLoadMore(
      [
        firm.id,
        selectedPeriod.asOfDate,
        selectedPeriod.dateBasis,
        nextCursor,
      ].join(':'),
    );
    if (!request) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await callThirteenFRoute<HoldingsPageEnvelope>({
        action: 'holdings',
        firmId: firm.id,
        asOfDate: selectedPeriod.asOfDate,
        dateBasis: selectedPeriod.dateBasis,
        cursor: nextCursor,
        limit: 100,
        order: 'value_desc',
      });
      if (!requestTracker.current.isLoadMoreCurrent(request)) return;
      setHoldings((current) => [...current, ...page.items]);
      setTotalCount(page.totalCount);
      setTotalReportedValue(page.totalReportedValue);
      setNextCursor(page.pageInfo.endCursor ?? undefined);
      setHasNextPage(Boolean(page.pageInfo.hasNextPage));
    } catch {
      if (requestTracker.current.isLoadMoreCurrent(request)) {
        setLoadMoreError('Could not load more holdings. Try again.');
      }
    } finally {
      if (requestTracker.current.finishLoadMore(request)) {
        setLoadingMore(false);
      }
    }
  };

  if (status === 'loading') {
    return (
      <div style={STYLES.status} role="status" aria-live="polite">
        Loading 13F holdings…
      </div>
    );
  }
  if (status === 'missing') {
    return (
      <div style={STYLES.panel}>
        <div style={STYLES.status}>No 13F firm is linked to this company.</div>
      </div>
    );
  }
  if (status === 'no-sec') {
    return (
      <div style={STYLES.panel}>
        <div style={STYLES.status}>
          No 13F holdings period is available for this company.
        </div>
      </div>
    );
  }
  if (status === 'error' || !firm || !selectedPeriod) {
    return (
      <div style={STYLES.panel}>
        <div style={STYLES.error} role="alert">
          Could not load this company’s 13F holdings.
        </div>
      </div>
    );
  }

  return (
    <div style={STYLES.panel}>
      <CompanyThirteenFContext outreach={outreach} targets={targets} />
      <FirmHoldings
        firm={firm}
        holdings={holdings}
        totalCount={totalCount}
        totalReportedValue={totalReportedValue}
        asOfDate={selectedPeriod.asOfDate}
        dateBasis={selectedPeriod.dateBasis}
      />
      <CompanyThirteenFLoadMore
        hasNextPage={hasNextPage}
        loadingMore={loadingMore}
        holdingsCount={holdings.length}
        totalCount={totalCount}
        error={loadMoreError}
        onLoadMore={loadMore}
      />
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: COMPANY_THIRTEEN_F_FRONT_COMPONENT_ID,
  name: 'Company 13F holdings',
  description:
    'Shows the current 13F positions for the firm linked to the open company.',
  component: CompanyThirteenF,
});
