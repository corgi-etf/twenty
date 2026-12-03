import type { CompanyOutreachSummary } from 'src/front-components/thirteen-f-workspace/types';

type ClientDependencies = {
  apiUrl: string;
  functionsUrl?: string;
  accessToken: string;
  fetcher: (input: string, init?: RequestInit) => Promise<globalThis.Response>;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isNullableString = (value: unknown): value is string | null =>
  value === null || typeof value === 'string';

const isNonNegativeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

const isNullableDate = (value: unknown): value is string | null =>
  value === null ||
  (typeof value === 'string' && Number.isFinite(Date.parse(value)));

const isCompanyOutreachProfile = (value: unknown) =>
  isRecord(value) &&
  typeof value.name === 'string' &&
  isNullableString(value.firmType) &&
  isNullableString(value.assetsUnderManagement) &&
  (value.employees === null || isNonNegativeInteger(value.employees)) &&
  isNullableString(value.totalAccounts) &&
  isNullableString(value.investmentAdviserRepresentatives);

const isCompanyOutreachMethodCounts = (value: unknown) =>
  isRecord(value) &&
  isNonNegativeInteger(value.phoneCall) &&
  isNonNegativeInteger(value.email) &&
  isNonNegativeInteger(value.linkedin) &&
  isNonNegativeInteger(value.meeting) &&
  isNonNegativeInteger(value.other);

const isCompanyOutreachSummary = (
  value: unknown,
): value is CompanyOutreachSummary =>
  isRecord(value) &&
  typeof value.companyId === 'string' &&
  UUID_PATTERN.test(value.companyId) &&
  isCompanyOutreachProfile(value.profile) &&
  typeof value.contacted === 'boolean' &&
  isNullableDate(value.lastContactedAt) &&
  isNonNegativeInteger(value.totalCount) &&
  isNonNegativeInteger(value.internalCount) &&
  isNonNegativeInteger(value.externalCount) &&
  isNonNegativeInteger(value.unassignedCount) &&
  isCompanyOutreachMethodCounts(value.methodCounts);

export const callCompanyOutreachSummaries = async (
  companyIds: string[],
  dependencies?: ClientDependencies,
): Promise<CompanyOutreachSummary[]> => {
  const apiUrl = dependencies?.apiUrl ?? process.env.TWENTY_API_URL ?? '';
  const functionsUrl =
    dependencies?.functionsUrl ?? process.env.TWENTY_FUNCTIONS_URL ?? '';
  const accessToken =
    dependencies?.accessToken ?? process.env.TWENTY_APP_ACCESS_TOKEN ?? '';
  const fetcher = dependencies?.fetcher ?? fetch;
  if ((!apiUrl && !functionsUrl) || !accessToken) {
    throw new Error('configuration_missing');
  }
  const routeUrl = functionsUrl
    ? `${functionsUrl.replace(/\/$/, '')}/outreach/company-summaries`
    : `${apiUrl.replace(/\/$/, '')}/s/outreach/company-summaries`;
  const response = await fetcher(routeUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ companyIds }),
  });
  if (!response.ok) throw new Error('company_outreach_request_failed');
  const result: unknown = await response.json();
  if (
    !result ||
    typeof result !== 'object' ||
    Array.isArray(result) ||
    !Array.isArray((result as { items?: unknown }).items)
  ) {
    throw new Error('company_outreach_response_malformed');
  }
  const items = (result as { items: unknown[] }).items;
  const requestedIds = new Set(companyIds);
  const seenIds = new Set<string>();
  const validatedItems: CompanyOutreachSummary[] = [];
  for (const item of items) {
    if (
      !isCompanyOutreachSummary(item) ||
      !requestedIds.has(item.companyId) ||
      seenIds.has(item.companyId)
    ) {
      throw new Error('company_outreach_response_malformed');
    }
    seenIds.add(item.companyId);
    validatedItems.push(item);
  }
  return validatedItems;
};
