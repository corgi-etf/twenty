export type DateBasis = 'SEC_REPORT_PERIOD' | 'LEGACY_AS_OF_UNVERIFIED';

export type VotingAuthority = {
  sole: string | null;
  shared: string | null;
  none: string | null;
};

export type Holding = {
  id: string;
  firmId: string;
  firmName: string;
  crmCompanyId: string | null;
  filingId: string;
  reportPeriod: string | null;
  asOfDate: string;
  dateBasis: DateBasis;
  filedAt: string | null;
  formType: string | null;
  coverage: string | null;
  securityId: string;
  issuerName: string;
  titleOfClass: string | null;
  cusip: string | null;
  ticker: string | null;
  reportedValue: string | null;
  sharesOrPrincipal: string | null;
  shareType: string | null;
  putCall: string | null;
  investmentDiscretion: string | null;
  otherManager: string | null;
  votingAuthority: VotingAuthority;
  portfolioPercent: string | null;
  quarterChange: string | null;
  quarterChangePercent: string | null;
};

export type FilingSummary = {
  id: string;
  reportPeriod: string | null;
  asOfDate: string;
  dateBasis: DateBasis;
  filedAt: string | null;
  formType: string | null;
  coverage: string | null;
  positionCount: number;
  totalReportedValue: string | null;
};

export type FirmSummary = {
  id: string;
  legalName: string;
  cik: string | null;
  crmCompanyId: string | null;
  latestAsOfDate: string;
  latestDateBasis: DateBasis;
  latestReportPeriod: string | null;
  latestFiledAt: string | null;
  latestFormType: string | null;
  latestCoverage: string | null;
  positionCount: number;
  totalReportedValue: string | null;
  topHoldings: Holding[];
};

export type FirmDetail = FirmSummary & { filingHistory: FilingSummary[] };

export type SecuritySummary = {
  id: string;
  issuerName: string;
  ticker: string | null;
  cusip: string | null;
};

export type PageInfo = {
  endCursor?: string | null;
  hasNextPage?: boolean;
};

export type PageEnvelope<T> = {
  items: T[];
  pageInfo: PageInfo;
  totalCount: number;
};

export type HoldingsPageEnvelope = PageEnvelope<Holding> & {
  totalReportedValue: string | null;
};

export type SearchResults = {
  firms: FirmSummary[];
  securities: SecuritySummary[];
};

export type PeriodOption = { asOfDate: string; dateBasis: DateBasis };

export type CompanySummary = {
  thirteenFFirmId: string;
  firm: FirmSummary;
} | null;

export type TargetMappingRelationship =
  | 'PEER_FUND'
  | 'REFERENCE_ASSET'
  | 'PORTFOLIO_CONSTITUENT'
  | 'SELF_FUND';

export type TargetMappingSource =
  | 'CURATED'
  | 'LEGACY_TAG'
  | 'COMPETITORS_MAP'
  | 'FUND_METADATA'
  | 'LATEST_HOLDINGS'
  | 'TWELVE_DATA_CATEGORY';

export type TargetMappingMode = 'NORMALIZED_DICTIONARY' | 'LEGACY_FALLBACK';

export type TargetComparableAsset = {
  securityId: string;
  ticker: string | null;
  issuerName: string | null;
  sharesOrPrincipal: string | null;
  reportedValue: string | null;
  reportedValueUnit: 'USD' | 'USD_THOUSANDS';
  portfolioPercent: string | null;
  ownershipPercent: string | null;
  mappingRelationship: TargetMappingRelationship;
  mappingSource: TargetMappingSource;
  mappingRank: number | null;
  mappingConfidence: string | null;
  mappingWeightPercent: string | null;
  mappingRationale: string | null;
};

export type FirmTargetSummary = {
  targetTicker: string;
  mappingSetVersion: string | null;
  mappingMode: TargetMappingMode;
  asOfDate: string;
  dateBasis: DateBasis;
  coverage: string | null;
  comparableAssets: TargetComparableAsset[];
  distinctComparableAssets: number;
  comparableExposurePercent: string | null;
  positionCount: number;
  totalReportedValue: string | null;
};

export type TargetFirmMatch = FirmTargetSummary & {
  firmId: string;
  legalName: string;
  cik: string | null;
  crmCompanyId: string | null;
};

export type CompanyOutreachProfile = {
  name: string;
  firmType: string | null;
  assetsUnderManagement: string | null;
  employees: number | null;
  totalAccounts: string | null;
  investmentAdviserRepresentatives: string | null;
};

export type CompanyOutreachMethodCounts = {
  phoneCall: number;
  email: number;
  linkedin: number;
  meeting: number;
  other: number;
};

export type CompanyOutreachSummary = {
  companyId: string;
  profile: CompanyOutreachProfile;
  contacted: boolean;
  lastContactedAt: string | null;
  totalCount: number;
  internalCount: number;
  externalCount: number;
  unassignedCount: number;
  methodCounts: CompanyOutreachMethodCounts;
};

export type TargetIntelligence = {
  targetTicker: string;
  peerFundFirmCount: number;
  peerFundLinkedFirmCount: number;
  peerFundContactedFirmCount: number;
  peerFundOutreachProfiledFirmCount: number;
  peerFundOutreachUnavailableFirmCount: number;
  peerFundUnmappedFirmCount: number;
  totalCount: number;
  linkedCompanyCount: number;
  contactedLinkedCount: number;
  outreachProfiledCompanyCount: number;
  outreachUnavailableCompanyCount: number;
  unmappedFirmCount: number;
  matches: Array<{
    match: TargetFirmMatch;
    outreach: CompanyOutreachSummary | null;
  }>;
};

export type HoldingsOrder = 'value_desc' | 'shares_desc' | 'ticker_asc';
export type HoldersMode = 'exact' | 'latest';

export type ThirteenFQuery =
  | { action: 'summary' }
  | { action: 'periods' }
  | {
      action: 'firms';
      q?: string;
      asOfDate?: string;
      dateBasis?: DateBasis;
      cursor?: string;
      limit?: number;
    }
  | { action: 'search'; q: string; dateBasis?: DateBasis; limit?: number }
  | { action: 'firm'; firmId: string }
  | {
      action: 'holdings';
      firmId: string;
      asOfDate?: string;
      dateBasis?: DateBasis;
      q?: string;
      cursor?: string;
      limit?: number;
      order?: HoldingsOrder;
    }
  | {
      action: 'holders';
      securityId: string;
      asOfDate?: string;
      dateBasis?: DateBasis;
      mode?: HoldersMode;
      cursor?: string;
      limit?: number;
    }
  | {
      action: 'targetHolders';
      targetTicker: string;
      cursor?: string;
      limit?: number;
    }
  | { action: 'firmTargets'; firmId: string }
  | { action: 'company'; companyId: string };
