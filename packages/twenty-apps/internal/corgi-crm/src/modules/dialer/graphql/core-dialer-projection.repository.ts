import type { RawCoreGraphqlTransport } from 'src/modules/core/graphql/raw-core-graphql.transport';
import type {
  DialerCallRecord,
  DialerOutreachProjection,
  DialerProjectionRepository,
} from 'src/modules/dialer/dialer-projection.types';

const FIND_DIALER_CALL = `
  query FindDialerCallForOutreach($filter: DialerCallFilterInput, $first: Int!) {
    dialerCalls(filter: $filter, first: $first) {
      edges {
        node {
          id attemptId name outcome callResult notes durationSeconds calledAt
          companyId company { id name }
          personId person { id companyId company { id name } }
          recording { primaryLinkUrl }
          createdAt createdBy { workspaceMemberId }
        }
      }
    }
  }
`;

const FIND_COMPANY = `
  query FindDialerCompanyForOutreach($filter: CompanyFilterInput, $first: Int!) {
    companies(filter: $filter, first: $first) {
      edges { node { id name } }
    }
  }
`;

const FIND_OUTREACH_ACTIVITY = `
  query FindDialerOutreachActivity($filter: OutreachActivityFilterInput, $first: Int!) {
    outreachActivities(filter: $filter, first: $first) {
      edges {
        node {
          id name companyId contactId wholesalerId activityType outcome notes
          occurredAt dialerSourceKey dialerOutcome callResult
          callDurationSeconds recordingUrl
        }
      }
    }
  }
`;

const CREATE_OUTREACH_ACTIVITY = `
  mutation CreateDialerOutreachActivity($data: OutreachActivityCreateInput!) {
    createOutreachActivity(data: $data) { id }
  }
`;

const UPDATE_OUTREACH_ACTIVITY = `
  mutation UpdateDialerOutreachActivity(
    $filter: OutreachActivityFilterInput!
    $data: OutreachActivityUpdateInput!
  ) {
    updateOutreachActivities(filter: $filter, data: $data) { id }
  }
`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const oneNode = (
  value: unknown,
  label: string,
): Record<string, unknown> | null => {
  if (!isRecord(value) || !Array.isArray(value.edges)) {
    throw new Error(`${label} response was malformed`);
  }
  if (value.edges.length === 0) return null;
  if (value.edges.length !== 1) {
    throw new Error(`${label} response contained duplicate records`);
  }
  const edge = value.edges[0];
  if (!isRecord(edge) || !isRecord(edge.node) || typeof edge.node.id !== 'string') {
    throw new Error(`${label} response was malformed`);
  }
  return edge.node;
};

const confirmedId = (value: unknown, expectedId: string, label: string) => {
  if (!isRecord(value) || value.id !== expectedId) {
    throw new Error(`${label} did not return the deterministic id`);
  }
  return { id: expectedId };
};

export class CoreDialerProjectionRepository
  implements DialerProjectionRepository
{
  public constructor(
    private readonly transport: Pick<RawCoreGraphqlTransport, 'request'>,
  ) {}

  public async getDialerCall(id: string): Promise<DialerCallRecord | null> {
    const response = await this.transport.request<
      { dialerCalls?: unknown },
      { filter: { id: { eq: string } }; first: number }
    >({
      operationName: 'FindDialerCallForOutreach',
      document: FIND_DIALER_CALL,
      variables: { filter: { id: { eq: id } }, first: 2 },
    });
    const node = oneNode(response.dialerCalls, 'dialer call');
    if (!node) return null;
    if (node.id !== id) throw new Error('dialer call response returned another record');
    return node as DialerCallRecord;
  }

  public async getCompany(
    id: string,
  ): Promise<{ id: string; name?: string | null } | null> {
    const response = await this.transport.request<
      { companies?: unknown },
      { filter: { id: { eq: string } }; first: number }
    >({
      operationName: 'FindDialerCompanyForOutreach',
      document: FIND_COMPANY,
      variables: { filter: { id: { eq: id } }, first: 2 },
    });
    const node = oneNode(response.companies, 'dialer company');
    if (!node) return null;
    if (node.id !== id) {
      throw new Error('dialer company response returned another record');
    }
    return node as { id: string; name?: string | null };
  }

  public async getOutreachActivity(
    id: string,
  ): Promise<DialerOutreachProjection | null> {
    const response = await this.transport.request<
      { outreachActivities?: unknown },
      { filter: { id: { eq: string } }; first: number }
    >({
      operationName: 'FindDialerOutreachActivity',
      document: FIND_OUTREACH_ACTIVITY,
      variables: { filter: { id: { eq: id } }, first: 2 },
    });
    const node = oneNode(response.outreachActivities, 'dialer outreach activity');
    if (!node) return null;
    if (node.id !== id) {
      throw new Error('dialer outreach activity response returned another record');
    }
    return node as DialerOutreachProjection;
  }

  public async createOutreachActivity(
    projection: DialerOutreachProjection,
  ): Promise<{ id: string }> {
    const response = await this.transport.request<
      { createOutreachActivity?: unknown },
      { data: DialerOutreachProjection }
    >({
      operationName: 'CreateDialerOutreachActivity',
      document: CREATE_OUTREACH_ACTIVITY,
      variables: { data: projection },
    });
    return confirmedId(
      response.createOutreachActivity,
      projection.id,
      'Dialer outreach create',
    );
  }

  public async updateOutreachActivity(
    id: string,
    projection: Omit<DialerOutreachProjection, 'id'>,
  ): Promise<{ id: string }> {
    const response = await this.transport.request<
      { updateOutreachActivities?: unknown },
      {
        filter: { id: { eq: string } };
        data: Omit<DialerOutreachProjection, 'id'>;
      }
    >({
      operationName: 'UpdateDialerOutreachActivity',
      document: UPDATE_OUTREACH_ACTIVITY,
      variables: { filter: { id: { eq: id } }, data: projection },
    });
    const rows = response.updateOutreachActivities;
    if (!Array.isArray(rows) || rows.length !== 1) {
      throw new Error('Dialer outreach update did not return the deterministic id');
    }
    return confirmedId(rows[0], id, 'Dialer outreach update');
  }
}
