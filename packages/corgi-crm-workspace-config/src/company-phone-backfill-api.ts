import type {
  CompanyPhoneBackfillApi,
  CompanyPhoneRecord,
} from './company-phone-backfill.ts';
import type {
  WorkspaceConfigRequestContext,
  WorkspaceConfigResponse,
} from './twenty-api.ts';

type RequestGate = (
  operation: () => Promise<WorkspaceConfigResponse>,
) => Promise<WorkspaceConfigResponse>;

type RecordListResponse = {
  data?: Record<string, unknown>;
  pageInfo?: { hasNextPage?: boolean; endCursor?: string | null };
};

const disposeAfterJson = async <T>(
  response: WorkspaceConfigResponse,
  operation: string,
): Promise<T> => {
  try {
    if (!response.ok()) {
      throw new Error(`${operation} failed with HTTP ${response.status()}`);
    }
    try {
      return (await response.json()) as T;
    } catch {
      throw new Error(`${operation} response was not valid JSON`);
    }
  } finally {
    await response.dispose();
  }
};

const assertCompanyPhoneRecord = (value: unknown): CompanyPhoneRecord => {
  if (typeof value !== 'object' || value === null) {
    throw new Error('Company phone list contains an invalid record');
  }
  const record = value as Record<string, unknown>;
  if (
    typeof record.id !== 'string' ||
    typeof record.updatedAt !== 'string' ||
    !(
      record.firmPhone === undefined ||
      record.firmPhone === null ||
      typeof record.firmPhone === 'string'
    ) ||
    !(
      record.phones === undefined ||
      record.phones === null ||
      typeof record.phones === 'object'
    )
  ) {
    throw new Error('Company phone list contains an invalid record');
  }

  return record as CompanyPhoneRecord;
};

export const createCompanyPhoneBackfillApi = ({
  request,
  origin,
  requestGate,
}: {
  request: WorkspaceConfigRequestContext;
  origin: string;
  requestGate: RequestGate;
}): CompanyPhoneBackfillApi => {
  if (origin !== 'https://crm.corgiinvest.com') {
    throw new Error('Company phone backfill origin is not approved');
  }
  const restUrl = (path: string): string =>
    `${origin}/rest/${path.replace(/^\//u, '')}`;
  const headers = { Origin: origin };

  return {
    async listCompanies(): Promise<CompanyPhoneRecord[]> {
      const companies: CompanyPhoneRecord[] = [];
      let cursor: string | undefined;
      do {
        const query = new URLSearchParams({ limit: '100', depth: '0' });
        if (cursor) query.set('starting_after', cursor);
        const response = await requestGate(() =>
          request.get(`${restUrl('companies')}?${query.toString()}`, {
            headers,
          }),
        );
        const body = await disposeAfterJson<RecordListResponse>(
          response,
          'List companies for phone backfill',
        );
        const pageCompanies = body.data?.companies;
        if (!Array.isArray(pageCompanies)) {
          throw new Error('Company phone list response has an invalid shape');
        }
        companies.push(...pageCompanies.map(assertCompanyPhoneRecord));
        cursor = body.pageInfo?.hasNextPage
          ? (body.pageInfo.endCursor ?? undefined)
          : undefined;
        if (body.pageInfo?.hasNextPage && !cursor) {
          throw new Error('Company phone pagination omitted its cursor');
        }
      } while (cursor);

      return companies;
    },

    async conditionalPatchCompany(id, expectedUpdatedAt, data): Promise<void> {
      const filter = `and(id[eq]:${JSON.stringify(id)},updatedAt[eq]:${JSON.stringify(expectedUpdatedAt)})`;
      const query = new URLSearchParams({ filter, depth: '0' });
      const response = await requestGate(() =>
        request.patch(`${restUrl('companies')}?${query.toString()}`, {
          headers,
          data,
        }),
      );
      const body = await disposeAfterJson<RecordListResponse>(
        response,
        'Company phone backfill update',
      );
      const updated = body.data?.updateCompanies;
      if (
        !Array.isArray(updated) ||
        updated.length !== 1 ||
        (updated[0] as { id?: unknown } | undefined)?.id !== id
      ) {
        throw new Error('Company phone backfill concurrency conflict');
      }
    },
  };
};
