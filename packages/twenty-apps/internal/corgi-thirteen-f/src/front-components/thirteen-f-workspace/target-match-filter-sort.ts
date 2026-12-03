import type {
  CompanyOutreachMethodCounts,
  FirmTargetSummary,
  TargetIntelligence,
  TargetMappingRelationship,
} from 'src/front-components/thirteen-f-workspace/types';
import { parseIsoTimestamp } from 'src/front-components/thirteen-f-workspace/iso-timestamp';

export type OutreachStatus = 'contacted' | 'uncontacted' | 'unknown';
export type CrmMappingFilter = 'all' | 'mapped' | 'unmapped';
export type ContactMethod = keyof CompanyOutreachMethodCounts;
export type TargetMatchSortField =
  | 'peer_exposure'
  | 'mapped_exposure'
  | 'portfolio_value'
  | 'aum'
  | 'contact_recency'
  | 'total_contacts'
  | 'distinct_mapped_assets'
  | 'positions'
  | 'firm_name';
export type SortDirection = 'asc' | 'desc';
export type CompanyFundSortField =
  | 'target_ticker'
  | 'mapped_exposure'
  | 'peer_exposure';

export type TargetMatchFilters = {
  outreachStatuses: OutreachStatus[];
  crmMapping: CrmMappingFilter;
  mappedTickers: string[];
  relationships: TargetMappingRelationship[];
  contactMethods: ContactMethod[];
  peerExposureMin: string;
  peerExposureMax: string;
  mappedExposureMin: string;
  mappedExposureMax: string;
  portfolioValueMin: string;
  portfolioValueMax: string;
  aumMin: string;
  aumMax: string;
  positionsMin: string;
  positionsMax: string;
  totalContactsMin: string;
  totalContactsMax: string;
  lastContactedFrom: string;
  lastContactedTo: string;
};

export type TargetMatchSort = {
  field: TargetMatchSortField;
  direction: SortDirection;
};

export type TargetMatchFilterOptions = {
  mappedTickers: string[];
  relationships: TargetMappingRelationship[];
  contactMethods: ContactMethod[];
};

export type TargetMatchFilterErrors = Partial<
  Record<
    | 'peerExposure'
    | 'mappedExposure'
    | 'portfolioValue'
    | 'aum'
    | 'positions'
    | 'totalContacts'
    | 'lastContacted',
    string
  >
>;

export type CompanyFundFilters = {
  targetTickers: string[];
  relationships: TargetMappingRelationship[];
};

export type CompanyFundSort = {
  field: CompanyFundSortField;
  direction: SortDirection;
};

export type CompanyFundFilterOptions = {
  targetTickers: string[];
  relationships: TargetMappingRelationship[];
};

type MatchRow = TargetIntelligence['matches'][number];
type Range = { min: number | null; max: number | null; invalid: boolean };

const RELATIONSHIP_ORDER: TargetMappingRelationship[] = [
  'PEER_FUND',
  'REFERENCE_ASSET',
  'PORTFOLIO_CONSTITUENT',
  'SELF_FUND',
];
const CONTACT_METHOD_ORDER: ContactMethod[] = [
  'email',
  'phoneCall',
  'linkedin',
  'meeting',
  'other',
];

export const DEFAULT_TARGET_MATCH_FILTERS: TargetMatchFilters = {
  outreachStatuses: [],
  crmMapping: 'all',
  mappedTickers: [],
  relationships: [],
  contactMethods: [],
  peerExposureMin: '',
  peerExposureMax: '',
  mappedExposureMin: '',
  mappedExposureMax: '',
  portfolioValueMin: '',
  portfolioValueMax: '',
  aumMin: '',
  aumMax: '',
  positionsMin: '',
  positionsMax: '',
  totalContactsMin: '',
  totalContactsMax: '',
  lastContactedFrom: '',
  lastContactedTo: '',
};

export const DEFAULT_TARGET_MATCH_SORT: TargetMatchSort = {
  field: 'peer_exposure',
  direction: 'desc',
};

export const DEFAULT_COMPANY_FUND_FILTERS: CompanyFundFilters = {
  targetTickers: [],
  relationships: [],
};

export const DEFAULT_COMPANY_FUND_SORT: CompanyFundSort = {
  field: 'mapped_exposure',
  direction: 'desc',
};

export const parseMetricNumber = (
  value: string | number | null | undefined,
): number | null => {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  if (!normalized) return null;
  const match =
    /^\$?((?:[0-9]+(?:,[0-9]{3})*)|(?:[0-9]+))(?:\.([0-9]+))?\s*([KMBT])?%?$/i.exec(
      normalized,
    );
  if (!match) return null;
  const integer = match[1]?.replace(/,/g, '');
  if (!integer) return null;
  const numeric = Number(`${integer}${match[2] ? `.${match[2]}` : ''}`);
  const multiplier =
    {
      K: 1_000,
      M: 1_000_000,
      B: 1_000_000_000,
      T: 1_000_000_000_000,
    }[match[3]?.toUpperCase() ?? ''] ?? 1;
  const parsed = numeric * multiplier;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

const parseInteger = (
  value: string | number | null | undefined,
): number | null => {
  const parsed = parseMetricNumber(value);
  return parsed !== null && Number.isSafeInteger(parsed) ? parsed : null;
};

const parseRange = (
  minValue: string,
  maxValue: string,
  parser: (value: string) => number | null = parseMetricNumber,
): Range => {
  const min = minValue.trim() ? parser(minValue) : null;
  const max = maxValue.trim() ? parser(maxValue) : null;
  const invalid =
    (minValue.trim().length > 0 && min === null) ||
    (maxValue.trim().length > 0 && max === null) ||
    (min !== null && max !== null && min > max);
  return { min, max, invalid };
};

const inRange = (value: number | null, range: Range): boolean => {
  if (range.invalid) return false;
  if (range.min === null && range.max === null) return true;
  if (value === null || !Number.isFinite(value)) return false;
  if (range.min !== null && value < range.min) return false;
  if (range.max !== null && value > range.max) return false;
  return true;
};

const parseDateOnly = (value: string): number | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toISOString().slice(0, 10) === value ? parsed : null;
};

export const peerExposurePercent = (
  match: Pick<FirmTargetSummary, 'comparableAssets'>,
): number | null => {
  const peerAssets = match.comparableAssets.filter(
    (asset) => asset.mappingRelationship === 'PEER_FUND',
  );
  if (peerAssets.length === 0) return null;
  const known: number[] = [];
  for (const asset of peerAssets) {
    if (asset.portfolioPercent === null) continue;
    const exposure = parseMetricNumber(asset.portfolioPercent);
    if (exposure === null) return null;
    known.push(exposure);
  }
  if (known.length === 0) return null;
  return known.reduce((total, exposure) => total + exposure, 0);
};

const outreachStatus = (row: MatchRow): OutreachStatus => {
  if (!row.outreach) return 'unknown';
  return row.outreach.contacted ? 'contacted' : 'uncontacted';
};

const hasContactMethod = (row: MatchRow, method: ContactMethod) => {
  const count = row.outreach?.methodCounts[method];
  return typeof count === 'number' && Number.isSafeInteger(count) && count > 0;
};

const normalizedTicker = (value: string | null) => value?.trim().toUpperCase();

const compileDateRange = (filters: TargetMatchFilters): Range => {
  const from = filters.lastContactedFrom.trim()
    ? parseDateOnly(filters.lastContactedFrom.trim())
    : null;
  const toDate = filters.lastContactedTo.trim()
    ? parseDateOnly(filters.lastContactedTo.trim())
    : null;
  const to = toDate === null ? null : toDate + 86_400_000 - 1;
  return {
    min: from,
    max: to,
    invalid:
      (filters.lastContactedFrom.trim().length > 0 && from === null) ||
      (filters.lastContactedTo.trim().length > 0 && toDate === null) ||
      (from !== null && toDate !== null && from > toDate),
  };
};

const rangeError = (
  minValue: string,
  maxValue: string,
  parser: (value: string) => number | null,
  invalidMessage: string,
): string | null => {
  const min = minValue.trim() ? parser(minValue) : null;
  const max = maxValue.trim() ? parser(maxValue) : null;
  if (
    (minValue.trim().length > 0 && min === null) ||
    (maxValue.trim().length > 0 && max === null)
  ) {
    return invalidMessage;
  }
  if (min !== null && max !== null && min > max) {
    return 'Minimum must not exceed maximum.';
  }
  return null;
};

export const validateTargetMatchFilters = (
  filters: TargetMatchFilters,
): TargetMatchFilterErrors => {
  const errors: TargetMatchFilterErrors = {};
  const numericRanges = [
    ['peerExposure', filters.peerExposureMin, filters.peerExposureMax],
    ['mappedExposure', filters.mappedExposureMin, filters.mappedExposureMax],
    ['portfolioValue', filters.portfolioValueMin, filters.portfolioValueMax],
    ['aum', filters.aumMin, filters.aumMax],
  ] as const;
  for (const [key, min, max] of numericRanges) {
    const error = rangeError(
      min,
      max,
      parseMetricNumber,
      'Enter a valid non-negative number.',
    );
    if (error) errors[key] = error;
  }
  for (const [key, min, max] of [
    ['positions', filters.positionsMin, filters.positionsMax],
    ['totalContacts', filters.totalContactsMin, filters.totalContactsMax],
  ] as const) {
    const error = rangeError(
      min,
      max,
      parseInteger,
      'Enter a valid non-negative whole number.',
    );
    if (error) errors[key] = error;
  }

  const from = filters.lastContactedFrom.trim()
    ? parseDateOnly(filters.lastContactedFrom.trim())
    : null;
  const to = filters.lastContactedTo.trim()
    ? parseDateOnly(filters.lastContactedTo.trim())
    : null;
  if (
    (filters.lastContactedFrom.trim().length > 0 && from === null) ||
    (filters.lastContactedTo.trim().length > 0 && to === null)
  ) {
    errors.lastContacted = 'Enter a valid calendar date.';
  } else if (from !== null && to !== null && from > to) {
    errors.lastContacted = 'From date must not be after to date.';
  }
  return errors;
};

const matchesFilters = (
  row: MatchRow,
  filters: TargetMatchFilters,
  ranges: {
    peerExposure: Range;
    mappedExposure: Range;
    portfolioValue: Range;
    aum: Range;
    positions: Range;
    totalContacts: Range;
    lastContacted: Range;
  },
): boolean => {
  if (
    filters.outreachStatuses.length > 0 &&
    !filters.outreachStatuses.includes(outreachStatus(row))
  ) {
    return false;
  }
  const mapped = Boolean(row.match.crmCompanyId);
  if (filters.crmMapping === 'mapped' && !mapped) return false;
  if (filters.crmMapping === 'unmapped' && mapped) return false;

  const selectedTickers = new Set(
    filters.mappedTickers.map((ticker) => ticker.trim().toUpperCase()),
  );
  if (
    (selectedTickers.size > 0 || filters.relationships.length > 0) &&
    !row.match.comparableAssets.some((asset) => {
      const ticker = normalizedTicker(asset.ticker);
      const tickerMatches =
        selectedTickers.size === 0 ||
        (ticker ? selectedTickers.has(ticker) : false);
      const relationshipMatches =
        filters.relationships.length === 0 ||
        filters.relationships.includes(asset.mappingRelationship);
      return tickerMatches && relationshipMatches;
    })
  ) {
    return false;
  }
  if (
    filters.contactMethods.length > 0 &&
    !filters.contactMethods.some((method) => hasContactMethod(row, method))
  ) {
    return false;
  }

  return (
    inRange(peerExposurePercent(row.match), ranges.peerExposure) &&
    inRange(
      parseMetricNumber(row.match.comparableExposurePercent),
      ranges.mappedExposure,
    ) &&
    inRange(
      parseMetricNumber(row.match.totalReportedValue),
      ranges.portfolioValue,
    ) &&
    inRange(
      parseMetricNumber(row.outreach?.profile.assetsUnderManagement),
      ranges.aum,
    ) &&
    inRange(parseInteger(row.match.positionCount), ranges.positions) &&
    inRange(parseInteger(row.outreach?.totalCount), ranges.totalContacts) &&
    inRange(
      parseIsoTimestamp(row.outreach?.lastContactedAt),
      ranges.lastContacted,
    )
  );
};

const sortValue = (
  row: MatchRow,
  field: TargetMatchSortField,
): number | string | null => {
  switch (field) {
    case 'peer_exposure':
      return peerExposurePercent(row.match);
    case 'mapped_exposure':
      return parseMetricNumber(row.match.comparableExposurePercent);
    case 'portfolio_value':
      return parseMetricNumber(row.match.totalReportedValue);
    case 'aum':
      return parseMetricNumber(row.outreach?.profile.assetsUnderManagement);
    case 'contact_recency':
      return parseIsoTimestamp(row.outreach?.lastContactedAt);
    case 'total_contacts':
      return parseInteger(row.outreach?.totalCount);
    case 'distinct_mapped_assets':
      return parseInteger(row.match.distinctComparableAssets);
    case 'positions':
      return parseInteger(row.match.positionCount);
    case 'firm_name':
      return row.match.legalName;
  }
};

const compareKnown = (left: number | string, right: number | string) => {
  if (typeof left === 'string' && typeof right === 'string') {
    return left.localeCompare(right, undefined, { sensitivity: 'base' });
  }
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right;
  }
  return 0;
};

const compareRows = (
  left: MatchRow,
  right: MatchRow,
  sort: TargetMatchSort,
) => {
  const leftValue = sortValue(left, sort.field);
  const rightValue = sortValue(right, sort.field);
  if (leftValue === null && rightValue !== null) return 1;
  if (leftValue !== null && rightValue === null) return -1;
  if (leftValue !== null && rightValue !== null) {
    const result = compareKnown(leftValue, rightValue);
    if (result !== 0) return sort.direction === 'asc' ? result : -result;
  }
  const byName = left.match.legalName.localeCompare(
    right.match.legalName,
    undefined,
    {
      sensitivity: 'base',
    },
  );
  if (byName !== 0) return byName;
  return left.match.firmId.localeCompare(right.match.firmId);
};

export const filterAndSortTargetMatches = (
  rows: MatchRow[],
  filters: TargetMatchFilters,
  sort: TargetMatchSort,
): MatchRow[] => {
  const ranges = {
    peerExposure: parseRange(filters.peerExposureMin, filters.peerExposureMax),
    mappedExposure: parseRange(
      filters.mappedExposureMin,
      filters.mappedExposureMax,
    ),
    portfolioValue: parseRange(
      filters.portfolioValueMin,
      filters.portfolioValueMax,
    ),
    aum: parseRange(filters.aumMin, filters.aumMax),
    positions: parseRange(
      filters.positionsMin,
      filters.positionsMax,
      parseInteger,
    ),
    totalContacts: parseRange(
      filters.totalContactsMin,
      filters.totalContactsMax,
      parseInteger,
    ),
    lastContacted: compileDateRange(filters),
  };
  return rows
    .filter((row) => matchesFilters(row, filters, ranges))
    .sort((left, right) => compareRows(left, right, sort));
};

export const deriveTargetMatchFilterOptions = (
  rows: MatchRow[],
): TargetMatchFilterOptions => {
  const tickers = new Set<string>();
  const relationships = new Set<TargetMappingRelationship>();
  const contactMethods = new Set<ContactMethod>();
  for (const row of rows) {
    for (const comparable of row.match.comparableAssets) {
      const ticker = normalizedTicker(comparable.ticker);
      if (ticker) tickers.add(ticker);
      relationships.add(comparable.mappingRelationship);
    }
    for (const method of CONTACT_METHOD_ORDER) {
      if (hasContactMethod(row, method)) contactMethods.add(method);
    }
  }
  return {
    mappedTickers: [...tickers].sort((left, right) =>
      left.localeCompare(right),
    ),
    relationships: RELATIONSHIP_ORDER.filter((value) =>
      relationships.has(value),
    ),
    contactMethods: CONTACT_METHOD_ORDER.filter((value) =>
      contactMethods.has(value),
    ),
  };
};

export const targetMatchFiltersActive = (filters: TargetMatchFilters) =>
  JSON.stringify(filters) !== JSON.stringify(DEFAULT_TARGET_MATCH_FILTERS);

const companyFundSortValue = (
  target: FirmTargetSummary,
  field: CompanyFundSortField,
): number | string | null => {
  switch (field) {
    case 'target_ticker':
      return target.targetTicker;
    case 'mapped_exposure':
      return parseMetricNumber(target.comparableExposurePercent);
    case 'peer_exposure':
      return peerExposurePercent(target);
  }
};

export const filterAndSortCompanyFunds = (
  targets: FirmTargetSummary[],
  filters: CompanyFundFilters,
  sort: CompanyFundSort,
): FirmTargetSummary[] => {
  const selectedTickers = new Set(
    filters.targetTickers.map((ticker) => ticker.trim().toUpperCase()),
  );
  return targets
    .filter((target) => {
      if (
        selectedTickers.size > 0 &&
        !selectedTickers.has(target.targetTicker.trim().toUpperCase())
      ) {
        return false;
      }
      return (
        filters.relationships.length === 0 ||
        target.comparableAssets.some((asset) =>
          filters.relationships.includes(asset.mappingRelationship),
        )
      );
    })
    .sort((left, right) => {
      const leftValue = companyFundSortValue(left, sort.field);
      const rightValue = companyFundSortValue(right, sort.field);
      if (leftValue === null && rightValue !== null) return 1;
      if (leftValue !== null && rightValue === null) return -1;
      if (leftValue !== null && rightValue !== null) {
        const result = compareKnown(leftValue, rightValue);
        if (result !== 0) return sort.direction === 'asc' ? result : -result;
      }
      return left.targetTicker.localeCompare(right.targetTicker);
    });
};

export const deriveCompanyFundFilterOptions = (
  targets: FirmTargetSummary[],
): CompanyFundFilterOptions => {
  const tickers = new Set<string>();
  const relationships = new Set<TargetMappingRelationship>();
  for (const target of targets) {
    tickers.add(target.targetTicker.trim().toUpperCase());
    for (const comparable of target.comparableAssets) {
      relationships.add(comparable.mappingRelationship);
    }
  }
  return {
    targetTickers: [...tickers].sort((left, right) =>
      left.localeCompare(right),
    ),
    relationships: RELATIONSHIP_ORDER.filter((relationship) =>
      relationships.has(relationship),
    ),
  };
};
