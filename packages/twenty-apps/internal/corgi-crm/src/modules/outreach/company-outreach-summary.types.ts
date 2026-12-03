export type CompanyOutreachProfile = {
  name: string;
  firmType: string | null;
  assetsUnderManagement: string | null;
  employees: number | null;
  totalAccounts: string | null;
  investmentAdviserRepresentatives: string | null;
};

export type CompanyOutreachProfileRecord = CompanyOutreachProfile & {
  id: string;
};

export type CompanyOutreachActivityRecord = {
  id: string;
  companyId: string;
  activityType: string;
  occurredAt: string | null;
  createdAt: string | null;
  wholesalerId: string | null;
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

export type CompanyOutreachSummaryReader = {
  findCompaniesByIds(
    companyIds: string[],
  ): Promise<CompanyOutreachProfileRecord[]>;
  listActivitiesByCompanyIds(
    companyIds: string[],
  ): Promise<CompanyOutreachActivityRecord[]>;
};
