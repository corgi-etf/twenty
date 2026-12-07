import { CoreApiClient } from 'twenty-client-sdk/core';
import { RetryableLogicFunctionError } from 'twenty-sdk/logic-function';

import { RawCoreGraphqlTransport } from 'src/modules/core/graphql/raw-core-graphql.transport';
import { CoreDialerProjectionRepository } from 'src/modules/dialer/graphql/core-dialer-projection.repository';
import { projectDialerCall } from 'src/modules/dialer/services/project-dialer-call.service';
import { CoreWholesalerRepository } from 'src/modules/wholesaler/onboarding/graphql/core-wholesaler.repository';

type DialerCallEvent = {
  workspaceId?: string;
  recordId?: string;
  properties?: { after?: { id?: string | null } | null };
};

export const handleDialerCallEvent = async (
  payload: DialerCallEvent,
) => {
  if (
    !process.env.CORGI_CRM_WORKSPACE_ID ||
    payload.workspaceId !== process.env.CORGI_CRM_WORKSPACE_ID
  ) {
    return { status: 'skipped', reason: 'workspace_mismatch' } as const;
  }
  const dialerCallId = payload.recordId ?? payload.properties?.after?.id;
  if (!dialerCallId) {
    return { status: 'skipped', reason: 'missing_event_identity' } as const;
  }
  try {
    const transport = new RawCoreGraphqlTransport();
    const projection = await projectDialerCall({
      dialerCallId,
      repository: new CoreDialerProjectionRepository(transport),
      wholesalerReader: new CoreWholesalerRepository(
        new CoreApiClient(),
        transport,
      ),
    });
    return { status: 'handled', projection } as const;
  } catch {
    throw new RetryableLogicFunctionError(
      'Dialer call outreach projection did not complete',
    );
  }
};
