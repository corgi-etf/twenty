import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RetryableLogicFunctionError } from 'twenty-sdk/logic-function';

import createdFunction, {
  handler as createdHandler,
} from 'src/modules/dialer/on-dialer-call-created.logic-function';
import updatedFunction, {
  handler as updatedHandler,
} from 'src/modules/dialer/on-dialer-call-updated.logic-function';
import {
  DIALER_CALL_CREATED_FUNCTION_UNIVERSAL_IDENTIFIER,
  DIALER_CALL_UPDATED_FUNCTION_UNIVERSAL_IDENTIFIER,
} from 'src/modules/dialer/dialer-identifiers';
import { projectDialerCall } from 'src/modules/dialer/services/project-dialer-call.service';

vi.mock('src/modules/core/graphql/raw-core-graphql.transport', () => ({
  RawCoreGraphqlTransport: vi.fn(),
}));
vi.mock('src/modules/dialer/graphql/core-dialer-projection.repository', () => ({
  CoreDialerProjectionRepository: vi.fn(),
}));
vi.mock(
  'src/modules/wholesaler/onboarding/graphql/core-wholesaler.repository',
  () => ({ CoreWholesalerRepository: vi.fn() }),
);
vi.mock('twenty-client-sdk/core', () => ({ CoreApiClient: vi.fn() }));
vi.mock('src/modules/dialer/services/project-dialer-call.service', () => ({
  projectDialerCall: vi.fn(),
}));

const WORKSPACE_ID = '10000000-0000-4000-8000-000000000001';
const CALL_ID = '20000000-0000-4000-8000-000000000001';
const previousWorkspaceId = process.env.CORGI_CRM_WORKSPACE_ID;

const event = (overrides: Record<string, unknown> = {}) =>
  ({
    workspaceId: WORKSPACE_ID,
    recordId: CALL_ID,
    properties: { after: { id: CALL_ID } },
    ...overrides,
  }) as never;

describe('dialer call database triggers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CORGI_CRM_WORKSPACE_ID = WORKSPACE_ID;
    vi.mocked(projectDialerCall).mockResolvedValue({
      status: 'created',
      activityId: '30000000-0000-5000-8000-000000000001',
    });
  });

  afterEach(() => {
    if (previousWorkspaceId === undefined) delete process.env.CORGI_CRM_WORKSPACE_ID;
    else process.env.CORGI_CRM_WORKSPACE_ID = previousWorkspaceId;
  });

  it('registers create and update handlers on the external dialer object', () => {
    expect(createdFunction.config).toMatchObject({
      universalIdentifier: DIALER_CALL_CREATED_FUNCTION_UNIVERSAL_IDENTIFIER,
      name: 'on-dialer-call-created',
      databaseEventTriggerSettings: { eventName: 'dialerCall.created' },
    });
    expect(updatedFunction.config).toMatchObject({
      universalIdentifier: DIALER_CALL_UPDATED_FUNCTION_UNIVERSAL_IDENTIFIER,
      name: 'on-dialer-call-updated',
      databaseEventTriggerSettings: { eventName: 'dialerCall.updated' },
    });
  });

  it.each([createdHandler, updatedHandler])(
    'projects the current record for create and update deliveries',
    async (handler) => {
      await expect(handler(event())).resolves.toMatchObject({
        status: 'handled',
        projection: { status: 'created' },
      });
      expect(projectDialerCall).toHaveBeenCalledWith({
        dialerCallId: CALL_ID,
        repository: expect.anything(),
        wholesalerReader: expect.anything(),
      });
    },
  );

  it('rejects a different workspace before any projection access', async () => {
    await expect(
      createdHandler(
        event({ workspaceId: '40000000-0000-4000-8000-000000000001' }),
      ),
    ).resolves.toEqual({ status: 'skipped', reason: 'workspace_mismatch' });
    expect(projectDialerCall).not.toHaveBeenCalled();
  });

  it('skips a delivery with no record identity', async () => {
    await expect(
      updatedHandler(
        event({ recordId: undefined, properties: { after: {} } }),
      ),
    ).resolves.toEqual({
      status: 'skipped',
      reason: 'missing_event_identity',
    });
    expect(projectDialerCall).not.toHaveBeenCalled();
  });

  it('wraps a projection failure for safe platform retry', async () => {
    vi.mocked(projectDialerCall).mockRejectedValueOnce(
      new Error('outreach write timed out'),
    );
    await expect(createdHandler(event())).rejects.toBeInstanceOf(
      RetryableLogicFunctionError,
    );
  });
});
