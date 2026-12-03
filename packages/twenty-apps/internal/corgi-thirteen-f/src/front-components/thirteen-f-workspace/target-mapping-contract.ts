import type {
  FirmTargetSummary,
  PageEnvelope,
  TargetComparableAsset,
  TargetFirmMatch,
  TargetMappingMode,
  TargetMappingRelationship,
  TargetMappingSource,
} from 'src/front-components/thirteen-f-workspace/types';

const TARGET_TICKER_PATTERN = /^[A-Z0-9][A-Z0-9.-]{0,19}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const RELATIONSHIPS = new Set<TargetMappingRelationship>([
  'PEER_FUND',
  'REFERENCE_ASSET',
  'PORTFOLIO_CONSTITUENT',
  'SELF_FUND',
]);
const SOURCES = new Set<TargetMappingSource>([
  'CURATED',
  'LEGACY_TAG',
  'COMPETITORS_MAP',
  'FUND_METADATA',
  'LATEST_HOLDINGS',
  'TWELVE_DATA_CATEGORY',
]);
const MODES = new Set<TargetMappingMode>([
  'NORMALIZED_DICTIONARY',
  'LEGACY_FALLBACK',
]);

const malformed = (): never => {
  throw new Error('target_mapping_response_malformed');
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string =>
  typeof value === 'string';

const isNullableString = (value: unknown): value is string | null =>
  value === null || isString(value);

const isNonNegativeInteger = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;

const isDecimalInRange = (
  value: unknown,
  minimum: number,
  maximum: number,
  minimumExclusive = false,
) => {
  if (!isString(value) || value.trim() === '') return false;
  const parsed = Number(value);
  return (
    Number.isFinite(parsed) &&
    (minimumExclusive ? parsed > minimum : parsed >= minimum) &&
    parsed <= maximum
  );
};

const isOptionalDecimal = (
  value: unknown,
  minimum: number,
  maximum: number,
  minimumExclusive = false,
) =>
  value === null ||
  isDecimalInRange(value, minimum, maximum, minimumExclusive);

const isAsset = (value: unknown): value is TargetComparableAsset => {
  if (!isRecord(value)) return false;
  return (
    isString(value.securityId) &&
    isNullableString(value.ticker) &&
    isNullableString(value.issuerName) &&
    isNullableString(value.sharesOrPrincipal) &&
    isNullableString(value.reportedValue) &&
    (value.reportedValueUnit === 'USD' ||
      value.reportedValueUnit === 'USD_THOUSANDS') &&
    isNullableString(value.portfolioPercent) &&
    isNullableString(value.ownershipPercent) &&
    RELATIONSHIPS.has(value.mappingRelationship as TargetMappingRelationship) &&
    SOURCES.has(value.mappingSource as TargetMappingSource) &&
    (value.mappingRank === null ||
      (Number.isSafeInteger(value.mappingRank) &&
        (value.mappingRank as number) >= 1)) &&
    isOptionalDecimal(value.mappingConfidence, 0, 1) &&
    isOptionalDecimal(value.mappingWeightPercent, 0, 100, true) &&
    isNullableString(value.mappingRationale)
  );
};

const isSummary = (value: unknown): value is FirmTargetSummary => {
  if (!isRecord(value)) return false;
  const mode = value.mappingMode as TargetMappingMode;
  const version = value.mappingSetVersion;
  if (!MODES.has(mode) || !isNullableString(version)) return false;
  if (
    (mode === 'NORMALIZED_DICTIONARY' && !version) ||
    (mode === 'LEGACY_FALLBACK' && version !== null)
  ) {
    return false;
  }
  return (
    isString(value.targetTicker) &&
    TARGET_TICKER_PATTERN.test(value.targetTicker) &&
    isString(value.asOfDate) &&
    DATE_PATTERN.test(value.asOfDate) &&
    (value.dateBasis === 'SEC_REPORT_PERIOD' ||
      value.dateBasis === 'LEGACY_AS_OF_UNVERIFIED') &&
    (value.coverage === 'PARTIAL' || value.coverage === 'COMPLETE') &&
    Array.isArray(value.comparableAssets) &&
    value.comparableAssets.every(isAsset) &&
    isNonNegativeInteger(value.distinctComparableAssets) &&
    isNullableString(value.comparableExposurePercent) &&
    isNonNegativeInteger(value.positionCount) &&
    isNullableString(value.totalReportedValue)
  );
};

const isMatch = (value: unknown): value is TargetFirmMatch => {
  if (!isRecord(value) || !isSummary(value)) return false;
  const record = value as unknown as Record<string, unknown>;
  return (
    isString(record.firmId) &&
    isString(record.legalName) &&
    isNullableString(record.cik) &&
    isNullableString(record.crmCompanyId)
  );
};

export const parseFirmTargets = (value: unknown): FirmTargetSummary[] => {
  if (!Array.isArray(value) || !value.every(isSummary)) malformed();
  return value as FirmTargetSummary[];
};

export const parseTargetFirmMatchesPage = (
  value: unknown,
): PageEnvelope<TargetFirmMatch> => {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    !value.items.every(isMatch) ||
    !isRecord(value.pageInfo) ||
    typeof value.pageInfo.hasNextPage !== 'boolean' ||
    !isNullableString(value.pageInfo.endCursor) ||
    !isNonNegativeInteger(value.totalCount)
  ) {
    malformed();
  }
  return value as PageEnvelope<TargetFirmMatch>;
};
