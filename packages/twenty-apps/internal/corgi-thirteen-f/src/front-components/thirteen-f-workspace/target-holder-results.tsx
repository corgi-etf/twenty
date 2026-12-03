import {
  formatCount,
  formatDate,
  formatMoney,
  formatPercent,
} from 'src/front-components/thirteen-f-workspace/format';
import type {
  CompanyOutreachSummary,
  TargetFirmMatch,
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

const companySize = (outreach: CompanyOutreachSummary | null) => {
  if (!outreach) return 'Not linked to CRM';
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

const comparables = (match: TargetFirmMatch) =>
  match.comparableAssets
    .map((asset) => asset.ticker ?? asset.issuerName ?? 'Unknown asset')
    .join(', ');

export const TargetHolderResults = ({
  intelligence,
  onOpenCompany,
}: {
  intelligence: TargetIntelligence;
  onOpenCompany(companyId: string): void;
}) => (
  <section style={STYLES.stack} aria-label={`${intelligence.targetTicker} target holders`}>
    <div>
      <h2 style={STYLES.title}>{intelligence.targetTicker} comparable holders</h2>
      <div style={STYLES.muted}>
        Firms are matched by actual comparable assets tagged to this Corgi fund.
        Comparable exposure is the sum of known source portfolio percentages,
        not a similarity score.
      </div>
    </div>
    <div style={STYLES.summaryGrid}>
      <div style={STYLES.metric}>
        <div style={STYLES.metricValue}>
          {formatRate(
            intelligence.contactedLinkedCount,
            intelligence.linkedCompanyCount,
          )}
        </div>
        <div style={STYLES.muted}>
          contacted linked companies · {formatCount(intelligence.contactedLinkedCount)} of{' '}
          {formatCount(intelligence.linkedCompanyCount)}
        </div>
      </div>
      <div style={STYLES.metric}>
        <div style={STYLES.metricValue}>
          {formatRate(
            intelligence.contactedLinkedCount,
            intelligence.totalCount,
          )}
        </div>
        <div style={STYLES.muted}>
          known lower bound across all matching firms ·{' '}
          {formatCount(intelligence.contactedLinkedCount)} of{' '}
          {formatCount(intelligence.totalCount)}
        </div>
      </div>
      <div style={STYLES.metric}>
        <div style={STYLES.metricValue}>
          {formatCount(intelligence.unmappedFirmCount)}
        </div>
        <div style={STYLES.muted}>
          {formatCount(intelligence.unmappedFirmCount)}{' '}
          {intelligence.unmappedFirmCount === 1 ? 'unmapped firm' : 'unmapped firms'} without a CRM company link
        </div>
      </div>
    </div>
    <div style={STYLES.tableWrap}>
      <table style={STYLES.table} aria-label={`${intelligence.targetTicker} matching firms`}>
        <thead>
          <tr>
            <th scope="col" style={STYLES.th}>Firm</th>
            <th scope="col" style={STYLES.th}>Comparable assets</th>
            <th scope="col" style={STYLES.th}>Comparable exposure</th>
            <th scope="col" style={STYLES.th}>Portfolio</th>
            <th scope="col" style={STYLES.th}>Company size</th>
            <th scope="col" style={STYLES.th}>Contact history</th>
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
                  {formatDate(match.asOfDate)} · {match.coverage ?? 'Coverage unavailable'}
                </div>
              </td>
              <td style={STYLES.td}>
                {comparables(match) || 'No comparable asset labels'}
                <div style={STYLES.muted}>
                  {formatCount(match.distinctComparableAssets)} distinct comparable assets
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
                {Array.isArray(companySize(outreach))
                  ? (companySize(outreach) as string[]).map((value) => (
                      <div key={value}>{value}</div>
                    ))
                  : companySize(outreach)}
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
                ) : (
                  <span style={STYLES.muted}>Unknown — firm is not mapped to CRM</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>
);
