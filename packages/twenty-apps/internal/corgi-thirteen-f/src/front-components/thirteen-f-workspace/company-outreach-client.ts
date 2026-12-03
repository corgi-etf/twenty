import type { CompanyOutreachSummary } from 'src/front-components/thirteen-f-workspace/types';

type ClientDependencies = {
  apiUrl: string;
  functionsUrl?: string;
  accessToken: string;
  fetcher: (
    input: string,
    init?: RequestInit,
  ) => Promise<globalThis.Response>;
};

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
  return (result as { items: CompanyOutreachSummary[] }).items;
};
