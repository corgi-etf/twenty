import { type RawCoreGraphqlTransport } from 'src/modules/core/graphql/raw-core-graphql.transport';
import {
  type CompanyOutreachActivityRecord,
  type CompanyOutreachProfileRecord,
  type CompanyOutreachSummaryReader,
} from 'src/modules/outreach/company-outreach-summary.types';

const PAGE_SIZE = 100;
const MAX_PAGES = 100;

const FIND_COMPANIES_DOCUMENT = `
  query FindCompanyOutreachProfiles($companyIds: [UUID!]!, $first: Int!) {
    companies(filter: { id: { in: $companyIds } }, first: $first) {
      edges {
        node {
          id
          name
          firmType
          assetsUnderManagement
          employees
          totalAccounts
          investmentAdviserRepresentatives
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const LIST_ACTIVITIES_DOCUMENT = `
  query ListCompanyOutreachActivities(
    $companyIds: [UUID!]!
    $first: Int!
    $after: String
  ) {
    outreachActivities(
      filter: { companyId: { in: $companyIds } }
      first: $first
      after: $after
    ) {
      edges {
        node {
          id
          companyId
          activityType
          occurredAt
          createdAt
          wholesalerId
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

type RawCoreRequester = Pick<RawCoreGraphqlTransport, 'request'>;
type PageInfo =
  | { hasNextPage: false; endCursor?: unknown }
  | { hasNextPage: true; endCursor: string };
type Connection = { nodes: Record<string, unknown>[]; pageInfo: PageInfo };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const nullableString = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new Error('Expected a nullable string');
  return value.trim() || null;
};

const parseConnection = (value: unknown, subject: string): Connection => {
  if (
    !isRecord(value) ||
    !Array.isArray(value.edges) ||
    !isRecord(value.pageInfo) ||
    typeof value.pageInfo.hasNextPage !== 'boolean'
  ) {
    throw new Error(`${subject} connection was malformed`);
  }
  const nodes = value.edges.map((edge) => {
    if (!isRecord(edge) || !isRecord(edge.node)) {
      throw new Error(`${subject} connection was malformed`);
    }
    return edge.node;
  });
  if (value.pageInfo.hasNextPage) {
    if (
      typeof value.pageInfo.endCursor !== 'string' ||
      !value.pageInfo.endCursor.trim()
    ) {
      throw new Error(`${subject} pagination omitted its next cursor`);
    }
    return {
      nodes,
      pageInfo: {
        hasNextPage: true,
        endCursor: value.pageInfo.endCursor,
      },
    };
  }
  return { nodes, pageInfo: { hasNextPage: false } };
};

const parseCompany = (value: Record<string, unknown>) => {
  if (
    typeof value.id !== 'string' ||
    !value.id.trim() ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    !(
      value.employees === null ||
      value.employees === undefined ||
      (typeof value.employees === 'number' && Number.isFinite(value.employees))
    )
  ) {
    throw new Error('Company outreach profile was malformed');
  }
  return {
    id: value.id,
    name: value.name.trim(),
    firmType: nullableString(value.firmType),
    assetsUnderManagement: nullableString(value.assetsUnderManagement),
    employees:
      typeof value.employees === 'number' ? value.employees : null,
    totalAccounts: nullableString(value.totalAccounts),
    investmentAdviserRepresentatives: nullableString(
      value.investmentAdviserRepresentatives,
    ),
  } satisfies CompanyOutreachProfileRecord;
};

const parseActivity = (value: Record<string, unknown>) => {
  if (
    typeof value.id !== 'string' ||
    !value.id.trim() ||
    typeof value.companyId !== 'string' ||
    !value.companyId.trim() ||
    typeof value.activityType !== 'string' ||
    !value.activityType.trim()
  ) {
    throw new Error('Company outreach activity was malformed');
  }
  return {
    id: value.id,
    companyId: value.companyId,
    activityType: value.activityType.trim(),
    occurredAt: nullableString(value.occurredAt),
    createdAt: nullableString(value.createdAt),
    wholesalerId: nullableString(value.wholesalerId),
  } satisfies CompanyOutreachActivityRecord;
};

export class CoreCompanyOutreachSummaryRepository
  implements CompanyOutreachSummaryReader
{
  public constructor(private readonly rawClient: RawCoreRequester) {}

  public async findCompaniesByIds(
    companyIds: string[],
  ): Promise<CompanyOutreachProfileRecord[]> {
    const result = await this.rawClient.request<
      { companies?: unknown },
      { companyIds: string[]; first: number }
    >({
      operationName: 'FindCompanyOutreachProfiles',
      document: FIND_COMPANIES_DOCUMENT,
      variables: { companyIds, first: PAGE_SIZE },
    });
    const connection = parseConnection(result.companies, 'Company profile');
    if (connection.pageInfo.hasNextPage) {
      throw new Error('Company profile query exceeded its batch limit');
    }
    return connection.nodes.map(parseCompany);
  }

  public async listActivitiesByCompanyIds(
    companyIds: string[],
  ): Promise<CompanyOutreachActivityRecord[]> {
    const allowedCompanyIds = new Set(companyIds);
    const activities: CompanyOutreachActivityRecord[] = [];
    const seenActivityIds = new Set<string>();
    const seenCursors = new Set<string>();
    let cursor: string | null = null;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const result = await this.rawClient.request<
        { outreachActivities?: unknown },
        { companyIds: string[]; first: number; after: string | null }
      >({
        operationName: 'ListCompanyOutreachActivities',
        document: LIST_ACTIVITIES_DOCUMENT,
        variables: { companyIds, first: PAGE_SIZE, after: cursor },
      });
      const connection = parseConnection(
        result.outreachActivities,
        'Company outreach activity',
      );
      for (const node of connection.nodes) {
        const activity = parseActivity(node);
        if (!allowedCompanyIds.has(activity.companyId)) {
          throw new Error(
            'Company outreach activity query returned another company',
          );
        }
        if (!seenActivityIds.has(activity.id)) {
          seenActivityIds.add(activity.id);
          activities.push(activity);
        }
      }
      if (!connection.pageInfo.hasNextPage) return activities;
      const nextCursor = connection.pageInfo.endCursor;
      if (seenCursors.has(nextCursor)) {
        throw new Error(
          'Company outreach activity pagination has a repeated cursor',
        );
      }
      seenCursors.add(nextCursor);
      cursor = nextCursor;
    }
    throw new Error(
      `Company outreach activity pagination exceeded ${MAX_PAGES} pages`,
    );
  }
}
