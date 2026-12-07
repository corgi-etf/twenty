import {
  type DatabaseEventPayload,
  defineLogicFunction,
  type ObjectRecordUpdateEvent,
} from 'twenty-sdk/define';

import { handleDialerCallEvent } from 'src/modules/dialer/dialer-call-event.handler';
import { DIALER_CALL_UPDATED_FUNCTION_UNIVERSAL_IDENTIFIER } from 'src/modules/dialer/dialer-identifiers';

export const handler = (
  payload: DatabaseEventPayload<ObjectRecordUpdateEvent<{ id?: string }>>,
) => handleDialerCallEvent(payload as never);

export default defineLogicFunction({
  universalIdentifier: DIALER_CALL_UPDATED_FUNCTION_UNIVERSAL_IDENTIFIER,
  name: 'on-dialer-call-updated',
  description:
    'Reconciles the latest Corgi Dialer result into its one Outreach Activity.',
  timeoutSeconds: 30,
  handler,
  databaseEventTriggerSettings: { eventName: 'dialerCall.updated' },
});
