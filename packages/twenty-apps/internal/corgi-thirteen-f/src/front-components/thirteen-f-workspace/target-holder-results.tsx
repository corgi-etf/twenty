import {
  formatCount,
  formatDate,
  formatMoney,
  formatPercent,
} from 'src/front-components/thirteen-f-workspace/format';
import { TargetMappedAssets } from 'src/front-components/thirteen-f-workspace/target-mapped-assets';
import type {
  CompanyOutreachSummary,
  TargetIntelligence,
} from 'src/front-components/thirteen-f-workspace/types';

const STYLES = {
  stack: { display: 'flex', flexDirection: 'column', gap: 16 },
  summaryGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: 10,
  },
  metric: {
    border: '1px solid #E4E7EC',
    borderRadius: 10,
    background: '#F8FAFC',
    padding: 14,
  },
  metricValue: { color: '#141414', fontSize: 21, fontWeight: 700 },
  muted: { color: '#667085', fontSize: 12, lineHeight: 1.5 },
  title: { margin: 0, color: '#141414', fontSize: 20 },
  tableWrap: {
    overflowX: 'auto',
    border: '1px solid #E4E7EC',
    borderRadius: 10,
  },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 12 },
  th: {
    padding: '10px 12px',
    color: '#667085',
    background: '#F8FAFC',
    borderBottom: '1px solid #E4E7EC',
    textAlign: 'left',
    fontWeight: 600,
    whiteSpace: 'nowrap',
  },
  td: {
    padding: '11px 12px',
    color: '#141414',
    borderBottom: '1px solid #E4E7EC',
    verticalAlign: 'top',
  },
  button: {
    border: 0,
    padding: 0,
    background: 'transparent',
    color: '#5C3DF5',
    cursor: 'pointer',
    font: 'inherit',
    fontWeight: 650,
    textAlign: 'left',
  },
} as const;

const formatRate = (numerator: number, denominator: number) =>
  denominator === 0
    ? 'Not available'
    : `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(
        (numerator / denominator) * 100,
      )}%`;

const companySize = (
  outreach: CompanyOutreachSummary | null,
  linkedToCrm: boolean,
) => {
  if (!outreach) {
    return linkedToCrm
      ? 'Outreach and company profile unavailable'
      : 'Not linked to CRM';
  }
  return [
    outreach.profile.firmType ?? 'Firm type unavailable',
    `AUM ${outreach.profile.assetsUnderManagement ?? '—'}`,
    `${outreach.profile.employees ?? '—'} employees`,
    `${outreach.profile.totalAccounts ?? '—'} accounts`,
    `${outreach.profile.investmentAdviserRepresentatives ?? '—'} IARs`,
  ];
};

const methods = (summary: CompanyOutreachSummary) => {
  const values = [
    ['Email', summary.methodCounts.email],
    ['Phone', summary.methodCounts.phoneCall],
    ['LinkedIn', summary.methodCounts.linkedin],
    ['Meeting', summary.methodCounts.meeting],
    ['Other', summary.methodCounts.other],
  ] as const;
  const used = values
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${label} ${count}`);
  return used.length > 0 ? used.join(' · ') : 'No methods logged';
};

const parseMetric = (value: string | number | null | undefined) => {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const match = /^\$?([0-9]+(?:\.[0-9]+)?)\s*([KMBT])?$/i.exec(
    value.trim().replace(/,/g, ''),
  );
  if (!match) return null;
  const multipliers: Record<string, number> = {
    K: 1_000,
    M: 1_000_000,
    B: 1_000_000_000,
    T: 1_000_000_000_000,
  };
  const parsed =
    Number(match[1]) * (multipliers[match[2]?.toUpperCase() ?? ''] ?? 1);
  return Number.isFinite(parsed) ? parsed : null;
};

const summarize = (values: Array<number | null>) => {
  const known = values
    .filter((value): value is number => value !== null)
    .sort((left, right) => left - right);
  if (known.length === 0) return { count: 0, average: null, median: null };
  const middle = Math.floor(known.length / 2);
  const median =
    known.length % 2 === 0
      ? (known[middle - 1]! + known[middle]!) / 2
      : known[middle]!;
  return {
    count: known.length,
    average: known.reduce((total, value) => total + value, 0) / known.length,
    median,
  };
};

const formatAggregateNumber = (value: number | null) =>
  value === null
    ? 'Not available'
    : new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(
        value,
      );

const formatCompactMoney = (value: number | null) =>
  value === null
    ? 'Not available'
    : new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(value);

const TargetHolderAggregateSummary = ({
  intelligence,
}: {
  intelligence: TargetIntelligence;
}) => {
  const total = intelligence.totalCount;
  const comparableExposure = summarize(
    intelligence.matches.map(({ match }) =>
      parseMetric(match.comparableExposurePercent),
    ),
  );
  const portfolioValue = summarize(
    intelligence.matches.map(({ match }) =>
      parseMetric(match.totalReportedValue),
    ),
  );
  const positions = summarize(
    intelligence.matches.map(({ match }) => parseMetric(match.positionCount)),
  );
  const profiles = intelligence.matches.flatMap(({ outreach }) =>
    outreach ? [outreach.profile] : [],
  );
  const aum = summarize(
    profiles.map((profile) => parseMetric(profile.assetsUnderManagement)),
  );
  const employees = summarize(
    profiles.map((profile) => parseMetric(profile.employees)),
  );
  const accounts = summarize(
    profiles.map((profile) => parseMetric(profile.totalAccounts)),
  );
  const representatives = summarize(
    profiles.map((profile) =>
      parseMetric(profile.investmentAdviserRepresentatives),
    ),
  );

  return (
    <>
      <div style={STYLES.metric}>
        <strong>Mapped exposure (not a similarity score)</strong>
        <div style={STYLES.metricValue}>
          {comparableExposure.average === null
            ? 'Not available'
            : `${formatAggregateNumber(comparableExposure.average)}% average`}
        </div>
        <div style={STYLES.muted}>
          {comparableExposure.median === null
            ? 'Median unavailable'
            : `${formatAggregateNumber(comparableExposure.median)}% median`}{' '}
          · {formatCount(comparableExposure.count)} of {formatCount(total)}{' '}
          matching firms have known exposure
        </div>
      </div>
      <div style={STYLES.metric}>
        <strong>Portfolio scale</strong>
        <div style={STYLES.metricValue}>
          Median portfolio {formatCompactMoney(portfolioValue.median)}
        </div>
        <div style={STYLES.muted}>
          Median positions {formatAggregateNumber(positions.median)} ·{' '}
          {formatCount(portfolioValue.count)} of {formatCount(total)} known{' '}
          portfolio values · {formatCount(positions.count)} of{' '}
          {formatCount(total)} known position counts
        </div>
      </div>
      <div style={STYLES.metric}>
        <strong>CRM firm size</strong>
        <div style={STYLES.metricValue}>
          Median AUM {formatCompactMoney(aum.median)}
        </div>
        <div style={STYLES.muted}>
          Median employees {formatAggregateNumber(employees.median)} · median{' '}
          accounts {formatAggregateNumber(accounts.median)} · median IARs{' '}
          {formatAggregateNumber(representatives.median)}
        </div>
        <div style={STYLES.muted}>
          {formatCount(intelligence.outreachProfiledCompanyCount)} of{' '}
          {formatCount(total)} matching firms have CRM size profiles · AUM{' '}
          {formatCount(aum.count)} · employees {formatCount(employees.count)} ·{' '}
          accounts {formatCount(accounts.count)} · IARs{' '}
          {formatCount(representatives.count)}
        </div>
      </div>
    </>
  );
};

export const TargetHolderResults = ({
  intelligence,
  onOpenCompany,
}: {
  intelligence: TargetIntelligence;
  onOpenCompany(companyId: string): void;
}) => (
  <section
    style={STYLES.stack}
    aria-label={`${intelligence.targetTicker} target holders`}
  >
    <div>
      <h2 style={STYLES.title}>
        {intelligence.targetTicker} mapped-asset holders
      </h2>
      <div style={STYLES.muted}>
        Firms are matched by mapped peer funds, reference assets, portfolio
        constituents, or the Corgi fund itself. Mapped exposure is the sum of
        known source portfolio percentages, not a similarity score.
      </div>
    </div>
    <div style={STYLES.summaryGrid}>
      <div style={STYLES.metric}>
        <strong>Peer-fund firms contacted</strong>
        <div style={STYLES.metricValue}>
          {formatRate(
            intelligence.peerFundContactedFirmCount,
            intelligence.peerFundOutreachProfiledFirmCount,
          )}
        </div>
        <div style={STYLES.muted}>
          contacted among peer-fund firms with available outreach profiles ·{' '}
          {formatCount(intelligence.peerFundContactedFirmCount)} of{' '}
          {formatCount(intelligence.peerFundOutreachProfiledFirmCount)}
        </div>
        <div style={STYLES.muted}>
          {intelligence.peerFundOutreachUnavailableFirmCount > 0
            ? `${formatCount(intelligence.peerFundOutreachUnavailableFirmCount)} of ${formatCount(intelligence.peerFundLinkedFirmCount)} peer-fund linked firms unavailable`
            : `Outreach available for all ${formatCount(intelligence.peerFundLinkedFirmCount)} peer-fund linked firms`}
        </div>
        <div style={STYLES.muted}>
          {formatCount(intelligence.peerFundFirmCount)} peer-fund matching firms{' '}
          · {formatCount(intelligence.peerFundUnmappedFirmCount)} unmapped
        </div>
      </div>
      <div style={STYLES.metric}>
        <strong>Peer-fund coverage context</strong>
        <div style={STYLES.metricValue}>
          {formatRate(
            intelligence.peerFundContactedFirmCount,
            intelligence.peerFundFirmCount,
          )}
        </div>
        <div style={STYLES.muted}>
          peer-fund known lower bound across all peer-fund matching firms ·{' '}
          {formatCount(intelligence.peerFundContactedFirmCount)} of{' '}
          {formatCount(intelligence.peerFundFirmCount)}
        </div>
      </div>
      <div style={STYLES.metric}>
        <strong>All mapped-asset firms contacted</strong>
        <div style={STYLES.metricValue}>
          {formatRate(
            intelligence.contactedLinkedCount,
            intelligence.outreachProfiledCompanyCount,
          )}
        </div>
        <div style={STYLES.muted}>
          contacted among all mapped-asset firms with available outreach{' '}
          profiles · {formatCount(intelligence.contactedLinkedCount)} of{' '}
          {formatCount(intelligence.outreachProfiledCompanyCount)}
        </div>
        <div style={STYLES.muted}>
          {intelligence.outreachUnavailableCompanyCount > 0
            ? `${formatCount(intelligence.outreachUnavailableCompanyCount)} of ${formatCount(intelligence.linkedCompanyCount)} all-mapped linked companies unavailable`
            : `Outreach available for all ${formatCount(intelligence.linkedCompanyCount)} all-mapped linked companies`}
        </div>
      </div>
      <div style={STYLES.metric}>
        <strong>All mapped-asset coverage context</strong>
        <div style={STYLES.metricValue}>
          {formatRate(
            intelligence.contactedLinkedCount,
            intelligence.totalCount,
          )}
        </div>
        <div style={STYLES.muted}>
          all mapped-asset known lower bound across all matching firms ·{' '}
          {formatCount(intelligence.contactedLinkedCount)} of{' '}
          {formatCount(intelligence.totalCount)}
        </div>
      </div>
      <TargetHolderAggregateSummary intelligence={intelligence} />
      <div style={STYLES.metric}>
        <div style={STYLES.metricValue}>
          {formatCount(intelligence.unmappedFirmCount)}
        </div>
        <div style={STYLES.muted}>
          {formatCount(intelligence.unmappedFirmCount)}{' '}
          {intelligence.unmappedFirmCount === 1
            ? 'unmapped firm'
            : 'unmapped firms'}{' '}
          without a CRM company link
        </div>
      </div>
    </div>
    <div style={STYLES.tableWrap}>
      <table
        style={STYLES.table}
        aria-label={`${intelligence.targetTicker} matching firms`}
      >
        <thead>
          <tr>
            <th scope="col" style={STYLES.th}>
              Firm
            </th>
            <th scope="col" style={STYLES.th}>
              Mapped assets
            </th>
            <th scope="col" style={STYLES.th}>
              Mapped exposure
            </th>
            <th scope="col" style={STYLES.th}>
              Portfolio
            </th>
            <th scope="col" style={STYLES.th}>
              Company size
            </th>
            <th scope="col" style={STYLES.th}>
              Contact history
            </th>
          </tr>
        </thead>
        <tbody>
          {intelligence.matches.map(({ match, outreach }) => (
            <tr key={match.firmId}>
              <td style={STYLES.td}>
                {match.crmCompanyId ? (
                  <button
                    type="button"
                    style={STYLES.button}
                    onClick={() => onOpenCompany(match.crmCompanyId!)}
                  >
                    {match.legalName}
                  </button>
                ) : (
                  match.legalName
                )}
                <div style={STYLES.muted}>
                  {match.cik ? `CIK ${match.cik}` : 'CIK unavailable'} ·{' '}
                  {formatDate(match.asOfDate)} ·{' '}
                  {match.coverage ?? 'Coverage unavailable'}
                </div>
              </td>
              <td style={STYLES.td}>
                <TargetMappedAssets target={match} />
                <div style={STYLES.muted}>
                  {formatCount(match.distinctComparableAssets)} distinct mapped{' '}
                  assets
                </div>
              </td>
              <td style={STYLES.td}>
                {formatPercent(match.comparableExposurePercent)}
              </td>
              <td style={STYLES.td}>
                {formatMoney(match.totalReportedValue)}
                <div style={STYLES.muted}>
                  {formatCount(match.positionCount)} positions
                </div>
              </td>
              <td style={STYLES.td}>
                {Array.isArray(
                  companySize(outreach, Boolean(match.crmCompanyId)),
                )
                  ? (
                      companySize(
                        outreach,
                        Boolean(match.crmCompanyId),
                      ) as string[]
                    ).map((value) => <div key={value}>{value}</div>)
                  : companySize(outreach, Boolean(match.crmCompanyId))}
              </td>
              <td style={STYLES.td}>
                {outreach ? (
                  <>
                    <div>
                      {outreach.contacted
                        ? `Last contacted ${formatDate(outreach.lastContactedAt)}`
                        : 'Not contacted'}
                    </div>
                    <div style={STYLES.muted}>
                      Internal {outreach.internalCount} · External{' '}
                      {outreach.externalCount} · Unassigned{' '}
                      {outreach.unassignedCount}
                    </div>
                    <div style={STYLES.muted}>{methods(outreach)}</div>
                  </>
                ) : match.crmCompanyId ? (
                  <span style={STYLES.muted}>
                    Outreach and company profile unavailable
                  </span>
                ) : (
                  <span style={STYLES.muted}>
                    Unknown — firm is not mapped to CRM
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>
);
