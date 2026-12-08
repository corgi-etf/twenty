import { describe, expect, it, vi } from 'vitest';

import type {
  DialerCallRecord,
  DialerOutreachProjection,
  DialerProjectionRepository,
} from 'src/modules/dialer/dialer-projection.types';
import { projectDialerCall } from 'src/modules/dialer/services/project-dialer-call.service';

const call = (overrides: Partial<DialerCallRecord> = {}): DialerCallRecord => ({
  id: '10000000-0000-4000-8000-000000000001',
  attemptId: 'attempt-1',
  name: 'Call Acme',
  outcome: 'HIGH_INTEREST',
  callResult: 'CONNECTED',
  notes: 'Asked for a follow-up.',
  durationSeconds: 91,
  recording: { primaryLinkUrl: 'https://recordings.example/call-1' },
  calledAt: '2026-12-07T20:00:00.000Z',
  personId: '20000000-0000-4000-8000-000000000001',
  person: {
    id: '20000000-0000-4000-8000-000000000001',
    companyId: '30000000-0000-4000-8000-000000000001',
    company: {
      id: '30000000-0000-4000-8000-000000000001',
      name: 'Acme Advisors',
    },
  },
  createdAt: '2026-12-07T20:00:00.000Z',
  createdBy: {
    workspaceMemberId: '40000000-0000-4000-8000-000000000001',
  },
  ...overrides,
});

const repository = (record: DialerCallRecord | null = call()) => {
  const state = new Map<string, DialerOutreachProjection>();
  const repo: DialerProjectionRepository = {
    getDialerCall: vi.fn(async () => record),
    getCompany: vi.fn(async (id) => ({ id, name: 'Acme Advisors' })),
    getOutreachActivity: vi.fn(async (id) => state.get(id) ?? null),
    createOutreachActivity: vi.fn(async (projection) => {
      state.set(projection.id, projection);
      return { id: projection.id };
    }),
    updateOutreachActivity: vi.fn(async (id, projection) => {
      state.set(id, { id, ...projection });
      return { id };
    }),
  };
  return { repo, state };
};

const wholesalers = {
  findByWorkspaceMemberId: vi.fn(async () => [
    { id: '50000000-0000-4000-8000-000000000001' },
  ]),
};

describe('projectDialerCall', () => {
  it('creates one deterministic phone outreach projection with dialer details', async () => {
    const { repo, state } = repository();

    const result = await projectDialerCall({
      dialerCallId: call().id,
      repository: repo,
      wholesalerReader: wholesalers,
    });

    expect(result).toEqual({
      status: 'created',
      activityId: expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      ),
    });
    expect([...state.values()]).toEqual([
      {
        id: result.activityId,
        name: 'Phone call - Acme Advisors - 2026-12-07',
        companyId: '30000000-0000-4000-8000-000000000001',
        contactId: '20000000-0000-4000-8000-000000000001',
        wholesalerId: '50000000-0000-4000-8000-000000000001',
        activityType: 'PHONE_CALL',
        outcome: 'connected',
        notes: 'Asked for a follow-up.',
        occurredAt: '2026-12-07T20:00:00.000Z',
        dialerSourceKey: 'corgi-dialer:attempt-1',
        dialerOutcome: 'HIGH_INTEREST',
        callResult: 'CONNECTED',
        callDurationSeconds: 91,
        recordingUrl: 'https://recordings.example/call-1',
      },
    ]);
    expect(repo.getCompany).not.toHaveBeenCalled();
  });

  it('re-reads current call state and updates the same activity on replay', async () => {
    const record = call({ outcome: 'NO_ANSWER', callResult: 'NO_ANSWER' });
    const { repo, state } = repository(record);

    const first = await projectDialerCall({
      dialerCallId: record.id,
      repository: repo,
      wholesalerReader: wholesalers,
    });
    record.outcome = 'CONNECTED';
    record.callResult = 'CONNECTED';
    const second = await projectDialerCall({
      dialerCallId: record.id,
      repository: repo,
      wholesalerReader: wholesalers,
    });

    expect(first.activityId).toBe(second.activityId);
    expect(second.status).toBe('updated');
    expect(repo.createOutreachActivity).toHaveBeenCalledTimes(1);
    expect(repo.updateOutreachActivity).toHaveBeenCalledTimes(1);
    expect([...state.values()][0]).toMatchObject({
      outcome: 'connected',
      dialerOutcome: 'CONNECTED',
    });
  });

  it('treats reordered null optional fields as unchanged and falls back to the joined person id', async () => {
    const record = call({
      personId: null,
      notes: null,
      outcome: null,
      callResult: null,
      durationSeconds: null,
      recording: null,
    });
    const { repo, state } = repository(record);
    const first = await projectDialerCall({
      dialerCallId: record.id,
      repository: repo,
      wholesalerReader: wholesalers,
    });
    const activityId = 'activityId' in first ? first.activityId : undefined;
    if (!activityId) throw new Error('Expected projected activity');
    const created = state.get(activityId)!;
    state.set(activityId, {
      recordingUrl: null,
      callDurationSeconds: null,
      callResult: null,
      dialerOutcome: null,
      notes: null,
      outcome: created.outcome,
      activityType: created.activityType,
      wholesalerId: created.wholesalerId,
      contactId: created.contactId,
      companyId: created.companyId,
      dialerSourceKey: created.dialerSourceKey,
      occurredAt: created.occurredAt,
      name: created.name,
      id: created.id,
    } as unknown as DialerOutreachProjection);

    await expect(
      projectDialerCall({
        dialerCallId: record.id,
        repository: repo,
        wholesalerReader: wholesalers,
      }),
    ).resolves.toEqual({
      status: 'unchanged',
      activityId,
    });
    expect(created.contactId).toBe(record.person?.id);
    expect(repo.updateOutreachActivity).not.toHaveBeenCalled();
  });

  it.each([
    ['VOICEMAIL', 'CONNECTED', 'left_voicemail'],
    ['NO_ANSWER', 'NO_ANSWER', 'no_response'],
    ['BUSY', 'BUSY', 'no_response'],
    ['HARD_NO', 'CONNECTED', 'not_interested'],
    ['DNC', 'CONNECTED', 'not_interested'],
    [null, 'FAILED', 'no_response'],
    [null, 'IN_PROGRESS', 'other'],
  ])(
    'maps dialer outcome %s and result %s to %s',
    async (outcome, result, expected) => {
      const { repo, state } = repository(call({ outcome, callResult: result }));

      await projectDialerCall({
        dialerCallId: call().id,
        repository: repo,
        wholesalerReader: wholesalers,
      });

      expect([...state.values()][0]?.outcome).toBe(expected);
    },
  );

  it('uses the direct company when no person is linked', async () => {
    const { repo, state } = repository(
      call({
        personId: null,
        person: null,
        companyId: '30000000-0000-4000-8000-000000000009',
        company: {
          id: '30000000-0000-4000-8000-000000000009',
          name: 'Direct Company',
        },
      }),
    );

    await projectDialerCall({
      dialerCallId: call().id,
      repository: repo,
      wholesalerReader: wholesalers,
    });

    expect([...state.values()][0]).toMatchObject({
      companyId: '30000000-0000-4000-8000-000000000009',
      name: 'Phone call - Direct Company - 2026-12-07',
    });
    expect([...state.values()][0]).not.toHaveProperty('contactId');
  });

  it('uses the linked company name when a person company relation is unresolved', async () => {
    const companyId = '30000000-0000-4000-8000-000000000001';
    const record = call({
      companyId: null,
      company: null,
      person: {
        id: '20000000-0000-4000-8000-000000000001',
        companyId,
        company: null,
      },
    });
    const { repo, state } = repository(record);

    await projectDialerCall({
      dialerCallId: record.id,
      repository: repo,
      wholesalerReader: wholesalers,
    });

    expect([...state.values()][0]).toMatchObject({
      companyId,
      name: 'Phone call - Acme Advisors - 2026-12-07',
    });
    expect(repo.getCompany).toHaveBeenCalledOnce();
    expect(repo.getCompany).toHaveBeenCalledWith(companyId);
  });

  it('skips a missing or non-company call target without creating bad outreach', async () => {
    const { repo } = repository(
      call({ personId: null, person: null, companyId: null, company: null }),
    );

    await expect(
      projectDialerCall({
        dialerCallId: call().id,
        repository: repo,
        wholesalerReader: wholesalers,
      }),
    ).resolves.toEqual({ status: 'skipped', reason: 'missing_company' });
    expect(repo.createOutreachActivity).not.toHaveBeenCalled();
  });

  it('refuses missing or ambiguous creator-to-wholesaler ownership', async () => {
    for (const matches of [[], [{ id: 'one' }, { id: 'two' }]]) {
      const { repo } = repository();
      await expect(
        projectDialerCall({
          dialerCallId: call().id,
          repository: repo,
          wholesalerReader: {
            findByWorkspaceMemberId: vi.fn(async () => matches),
          },
        }),
      ).rejects.toThrow('exactly one wholesaler');
    }
  });
});
