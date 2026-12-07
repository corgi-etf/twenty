import {
  type DatabaseEventPayload,
  defineLogicFunction,
  type ObjectRecordCreateEvent,
} from 'twenty-sdk/define';

import { handleDialerCallEvent } from 'src/modules/dialer/dialer-call-event.handler';
import { DIALER_CALL_CREATED_FUNCTION_UNIVERSAL_IDENTIFIER } from 'src/modules/dialer/dialer-identifiers';

export const handler = (
  payload: DatabaseEventPayload<ObjectRecordCreateEvent<{ id?: string }>>,
) => handleDialerCallEvent(payload as never);

export default defineLogicFunction({
  universalIdentifier: DIALER_CALL_CREATED_FUNCTION_UNIVERSAL_IDENTIFIER,
  name: 'on-dialer-call-created',
  description:
    'Projects a newly created Corgi Dialer call into exactly one Outreach Activity.',
  timeoutSeconds: 30,
  handler,
  databaseEventTriggerSettings: { eventName: 'dialerCall.created' },
});
