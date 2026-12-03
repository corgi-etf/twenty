import { formatPercent } from 'src/front-components/thirteen-f-workspace/format';
import type {
  FirmTargetSummary,
  TargetComparableAsset,
  TargetMappingRelationship,
  TargetMappingSource,
} from 'src/front-components/thirteen-f-workspace/types';

const RELATIONSHIP_GROUPS: ReadonlyArray<{
  relationship: TargetMappingRelationship;
  label: string;
}> = [
  { relationship: 'PEER_FUND', label: 'Peer fund' },
  { relationship: 'REFERENCE_ASSET', label: 'Reference asset' },
  {
    relationship: 'PORTFOLIO_CONSTITUENT',
    label: 'Portfolio constituent',
  },
  { relationship: 'SELF_FUND', label: 'Self' },
];

const SOURCE_LABELS: Record<TargetMappingSource, string> = {
  CURATED: 'Curated',
  LEGACY_TAG: 'Legacy tag',
  COMPETITORS_MAP: 'Competitors map',
  FUND_METADATA: 'Fund metadata',
  LATEST_HOLDINGS: 'Latest holdings',
  TWELVE_DATA_CATEGORY: 'Twelve Data category',
};

const STYLES = {
  stack: { display: 'flex', flexDirection: 'column', gap: 8 },
  group: { display: 'flex', flexDirection: 'column', gap: 5 },
  assets: { display: 'flex', flexDirection: 'column', gap: 6 },
  asset: {
    borderLeft: '2px solid #E4E7EC',
    paddingLeft: 8,
  },
  muted: { color: '#667085', fontSize: 11, lineHeight: 1.45 },
  rationale: {
    color: '#475467',
    fontSize: 11,
    fontStyle: 'italic',
    lineHeight: 1.45,
  },
} as const;

const assetName = (asset: TargetComparableAsset) =>
  asset.ticker ?? asset.issuerName ?? 'Unknown asset';

const confidence = (value: string | null) => {
  if (value === null) return 'Confidence unavailable';
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 'Confidence unavailable';
  return `Confidence ${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 1,
  }).format(parsed * 100)}%`;
};

const provenance = (asset: TargetComparableAsset) =>
  [
    SOURCE_LABELS[asset.mappingSource],
    confidence(asset.mappingConfidence),
    asset.mappingRank === null
      ? 'Rank unavailable'
      : `Rank ${asset.mappingRank}`,
    asset.mappingWeightPercent === null
      ? null
      : `Weight ${formatPercent(asset.mappingWeightPercent)}`,
  ]
    .filter((value): value is string => value !== null)
    .join(' · ');

export const TargetMappingSetProvenance = ({
  target,
}: {
  target: FirmTargetSummary;
}) => (
  <div style={STYLES.muted}>
    {target.mappingMode === 'NORMALIZED_DICTIONARY'
      ? `Dictionary ${target.mappingSetVersion ?? 'version unavailable'}`
      : 'Legacy fallback · Legacy tag'}
  </div>
);

export const TargetMappedAssets = ({
  target,
}: {
  target: FirmTargetSummary;
}) => (
  <div style={STYLES.stack}>
    <TargetMappingSetProvenance target={target} />
    {RELATIONSHIP_GROUPS.map(({ relationship, label }) => {
      const assets = target.comparableAssets.filter(
        (asset) => asset.mappingRelationship === relationship,
      );
      if (assets.length === 0) return null;
      return (
        <div key={relationship} style={STYLES.group}>
          <strong>{label}</strong>
          <div style={STYLES.assets}>
            {assets.map((asset) => (
              <div
                key={`${asset.securityId}:${asset.mappingRank ?? 'none'}`}
                style={STYLES.asset}
              >
                <div>{assetName(asset)}</div>
                <div style={STYLES.muted}>
                  Exposure {formatPercent(asset.portfolioPercent)} ·{' '}
                  {provenance(asset)}
                </div>
                {asset.mappingRationale ? (
                  <div style={STYLES.rationale}>{asset.mappingRationale}</div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      );
    })}
  </div>
);
