import { EXTERNAL_WHOLESALER_ROLE } from 'src/constants';
import {
  type CompanyOutreachActivityRecord,
  type CompanyOutreachMethodCounts,
  type CompanyOutreachSummary,
  type CompanyOutreachSummaryReader,
} from 'src/modules/outreach/company-outreach-summary.types';
import { type WholesalerRoleReader } from 'src/modules/wholesaler/onboarding/types';

const emptyMethodCounts = (): CompanyOutreachMethodCounts => ({
  phoneCall: 0,
  email: 0,
  linkedin: 0,
  meeting: 0,
  other: 0,
});

const methodFor = (
  activityType: string,
): keyof CompanyOutreachMethodCounts => {
  const normalized = activityType.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (normalized.includes('phone') || normalized === 'call') return 'phoneCall';
  if (normalized.includes('email')) return 'email';
  if (normalized.includes('linkedin')) return 'linkedin';
  if (normalized.includes('meeting')) return 'meeting';
  return 'other';
};

const effectiveTimestamp = (activity: CompanyOutreachActivityRecord) => {
  for (const candidate of [activity.occurredAt, activity.createdAt]) {
    if (candidate && Number.isFinite(Date.parse(candidate))) return candidate;
  }
  return null;
};

export const buildCompanyOutreachSummaries = async ({
  companyIds,
  companyReader,
  roleReader,
}: {
  companyIds: string[];
  companyReader: CompanyOutreachSummaryReader;
  roleReader: WholesalerRoleReader;
}): Promise<CompanyOutreachSummary[]> => {
  const [companies, activities] = await Promise.all([
    companyReader.findCompaniesByIds(companyIds),
    companyReader.listActivitiesByCompanyIds(companyIds),
  ]);
  const companyById = new Map(companies.map((company) => [company.id, company]));
  for (const companyId of companyIds) {
    if (!companyById.has(companyId)) {
      throw new Error('Company summary query omitted a requested company');
    }
  }

  const ownerIds = [
    ...new Set(
      activities.flatMap((activity) =>
        activity.wholesalerId ? [activity.wholesalerId] : [],
      ),
    ),
  ];
  const roleByOwnerId = new Map(
    (await roleReader.findRolesByIds(ownerIds)).map((wholesaler) => [
      wholesaler.id,
      wholesaler.wholesalerRole?.trim().toUpperCase() ?? '',
    ]),
  );
  const activitiesByCompanyId = new Map<
    string,
    CompanyOutreachActivityRecord[]
  >();
  for (const activity of activities) {
    const current = activitiesByCompanyId.get(activity.companyId) ?? [];
    current.push(activity);
    activitiesByCompanyId.set(activity.companyId, current);
  }

  return companyIds.map((companyId) => {
    const company = companyById.get(companyId)!;
    const companyActivities = activitiesByCompanyId.get(companyId) ?? [];
    const methodCounts = emptyMethodCounts();
    let internalCount = 0;
    let externalCount = 0;
    let unassignedCount = 0;
    let latestTime = Number.NEGATIVE_INFINITY;
    let lastContactedAt: string | null = null;
    for (const activity of companyActivities) {
      methodCounts[methodFor(activity.activityType)] += 1;
      if (!activity.wholesalerId) {
        unassignedCount += 1;
      } else if (
        roleByOwnerId.get(activity.wholesalerId) === EXTERNAL_WHOLESALER_ROLE
      ) {
        externalCount += 1;
      } else {
        internalCount += 1;
      }
      const timestamp = effectiveTimestamp(activity);
      const time = timestamp ? Date.parse(timestamp) : Number.NEGATIVE_INFINITY;
      if (timestamp && time > latestTime) {
        latestTime = time;
        lastContactedAt = timestamp;
      }
    }
    return {
      companyId,
      profile: {
        name: company.name,
        firmType: company.firmType,
        assetsUnderManagement: company.assetsUnderManagement,
        employees: company.employees,
        totalAccounts: company.totalAccounts,
        investmentAdviserRepresentatives:
          company.investmentAdviserRepresentatives,
      },
      contacted: companyActivities.length > 0,
      lastContactedAt,
      totalCount: companyActivities.length,
      internalCount,
      externalCount,
      unassignedCount,
      methodCounts,
    };
  });
};
