import { describe, expect, it, vi } from 'vitest';

import { CoreDialerProjectionRepository } from 'src/modules/dialer/graphql/core-dialer-projection.repository';
import type { DialerOutreachProjection } from 'src/modules/dialer/dialer-projection.types';

type RepositoryTransport = ConstructorParameters<
  typeof CoreDialerProjectionRepository
>[0];

const withRequest = (request: unknown): RepositoryTransport => ({
  request: request as RepositoryTransport['request'],
});

const projection: DialerOutreachProjection = {
  id: '10000000-0000-5000-8000-000000000001',
  name: 'Phone call - Acme - 2026-12-07',
  companyId: '20000000-0000-4000-8000-000000000001',
  contactId: '30000000-0000-4000-8000-000000000001',
  wholesalerId: '40000000-0000-4000-8000-000000000001',
  activityType: 'PHONE_CALL',
  outcome: 'connected',
  notes: 'Interested',
  occurredAt: '2026-12-07T20:00:00.000Z',
  dialerSourceKey: 'corgi-dialer:attempt-1',
  dialerOutcome: 'HIGH_INTEREST',
  callResult: 'CONNECTED',
  callDurationSeconds: 45,
  recordingUrl: 'https://recordings.example/1',
};

describe('CoreDialerProjectionRepository', () => {
  it('reads one current dialer call with target, creator and recording fields', async () => {
    const request = vi.fn(async () => ({
      dialerCalls: {
        edges: [
          {
            node: {
              id: 'dialer-call-id',
              attemptId: 'attempt-1',
              personId: 'person-id',
              person: {
                id: 'person-id',
                companyId: 'company-id',
                company: { id: 'company-id', name: 'Acme' },
              },
              recording: {
                primaryLinkUrl: 'https://recordings.example/1',
              },
              createdBy: { workspaceMemberId: 'member-id' },
            },
          },
        ],
      },
    }));
    const repository = new CoreDialerProjectionRepository(withRequest(request));

    await expect(
      repository.getDialerCall('dialer-call-id'),
    ).resolves.toMatchObject({
      id: 'dialer-call-id',
      personId: 'person-id',
      person: { companyId: 'company-id' },
      createdBy: { workspaceMemberId: 'member-id' },
    });
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        operationName: 'FindDialerCallForOutreach',
        variables: {
          filter: { id: { eq: 'dialer-call-id' } },
          first: 2,
        },
        document: expect.stringContaining('createdBy'),
      }),
    );
  });

  it('rejects duplicate or malformed dialer call reads', async () => {
    for (const dialerCalls of [
      { edges: [{ node: { id: 'one' } }, { node: { id: 'two' } }] },
      { edges: [{ node: { attemptId: 'missing-id' } }] },
      null,
    ]) {
      const repository = new CoreDialerProjectionRepository(
        withRequest(vi.fn(async () => ({ dialerCalls }))),
      );
      await expect(repository.getDialerCall('call-id')).rejects.toThrow(
        'dialer call response',
      );
    }
  });

  it('reads the exact company used to recover a missing joined name', async () => {
    const request = vi.fn(async () => ({
      companies: {
        edges: [{ node: { id: 'company-id', name: 'Acme Advisors' } }],
      },
    }));
    const repository = new CoreDialerProjectionRepository(withRequest(request));

    await expect(repository.getCompany('company-id')).resolves.toEqual({
      id: 'company-id',
      name: 'Acme Advisors',
    });
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        operationName: 'FindDialerCompanyForOutreach',
        variables: {
          filter: { id: { eq: 'company-id' } },
          first: 2,
        },
        document: expect.stringContaining('companies'),
      }),
    );
  });

  it('reads, creates, and updates the exact deterministic outreach row', async () => {
    const request = vi.fn(
      async ({ operationName }: { operationName: string }) => {
        if (operationName === 'FindDialerOutreachActivity') {
          return { outreachActivities: { edges: [{ node: projection }] } };
        }
        if (operationName === 'CreateDialerOutreachActivity') {
          return { createOutreachActivity: { id: projection.id } };
        }
        return { updateOutreachActivities: [{ id: projection.id }] };
      },
    );
    const repository = new CoreDialerProjectionRepository(withRequest(request));

    await expect(
      repository.getOutreachActivity(projection.id),
    ).resolves.toEqual(projection);
    await expect(
      repository.createOutreachActivity(projection),
    ).resolves.toEqual({
      id: projection.id,
    });
    const { id, ...update } = projection;
    await expect(
      repository.updateOutreachActivity(id, update),
    ).resolves.toEqual({
      id,
    });
    expect(request).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        operationName: 'CreateDialerOutreachActivity',
        variables: { data: projection },
      }),
    );
    expect(request).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        operationName: 'UpdateDialerOutreachActivity',
        variables: { filter: { id: { eq: id } }, data: update },
      }),
    );
  });

  it('rejects write responses that do not confirm the requested id', async () => {
    const repository = new CoreDialerProjectionRepository(
      withRequest(
        vi.fn(async () => ({
          createOutreachActivity: { id: 'another-id' },
        })),
      ),
    );
    await expect(repository.createOutreachActivity(projection)).rejects.toThrow(
      'deterministic id',
    );
  });
});
