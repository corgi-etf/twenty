import {
  COMPANYOWNERSHIP_OBJECT_ID,
  OUTREACHFOLLOWUP_OBJECT_ID,
} from 'src/modules/experience/experience-identifiers';
import { COMPANY_ALLOCATION_OBJECT_UNIVERSAL_IDENTIFIER } from 'src/modules/allocation/allocation-identifiers';
import {
  defineApplicationRole,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { DEFAULT_ROLE_UNIVERSAL_IDENTIFIER } from 'src/constants';
import {
  CORGI_CRM_OUTREACH_ACTIVITY_OBJECT_UNIVERSAL_IDENTIFIER,
  CORGI_CRM_LEAD_ASSIGNMENT_OBJECT_UNIVERSAL_IDENTIFIER,
  CORGI_CRM_WHOLESALER_OBJECT_UNIVERSAL_IDENTIFIER,
} from 'src/role-object-identifiers';
import {
  TELEGRAM_DELIVERY_AUDIT_OBJECT_UNIVERSAL_IDENTIFIER,
  TELEGRAM_DELIVERY_OBJECT_UNIVERSAL_IDENTIFIER,
} from 'src/modules/telegram/telegram-persistence-identifiers';
import { MEETING_BOOKING_OBJECT_UNIVERSAL_IDENTIFIER } from 'src/modules/meeting/meeting-identifiers';
import { DIALER_CALL_OBJECT_UNIVERSAL_IDENTIFIER } from 'src/modules/dialer/dialer-identifiers';

const permission = (
  objectUniversalIdentifier: string,
  canUpdateObjectRecords: boolean,
) => ({
  objectUniversalIdentifier,
  canReadObjectRecords: true,
  canUpdateObjectRecords,
  canSoftDeleteObjectRecords: false,
  canDestroyObjectRecords: false,
});

export default defineApplicationRole({
  universalIdentifier: DEFAULT_ROLE_UNIVERSAL_IDENTIFIER,
  label: 'Corgi CRM function role',
  description:
    'Reads CRM identities and outreach context; writes Wholesaler identities, Outreach Activities, Meeting Bookings, follow-up Tasks, and app-owned Telegram delivery records.',
  canReadAllObjectRecords: false,
  canUpdateAllObjectRecords: false,
  canSoftDeleteAllObjectRecords: false,
  canDestroyAllObjectRecords: false,
  canUpdateAllSettings: false,
  canAccessAllTools: false,
  canBeAssignedToAgents: false,
  canBeAssignedToUsers: false,
  canBeAssignedToApiKeys: false,
  objectPermissions: [
    permission(
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
      false,
    ),
    permission(
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
      false,
    ),
    permission(
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
      false,
    ),
    // This object is owned by the independently versioned Corgi Dialer app.
    // Install that package before applying this role so the universal target
    // exists. The CRM can only read calls; it never changes dialer history.
    permission(DIALER_CALL_OBJECT_UNIVERSAL_IDENTIFIER, false),
    permission(CORGI_CRM_WHOLESALER_OBJECT_UNIVERSAL_IDENTIFIER, true),
    permission(CORGI_CRM_OUTREACH_ACTIVITY_OBJECT_UNIVERSAL_IDENTIFIER, true),
    permission(TELEGRAM_DELIVERY_OBJECT_UNIVERSAL_IDENTIFIER, true),
    permission(TELEGRAM_DELIVERY_AUDIT_OBJECT_UNIVERSAL_IDENTIFIER, true),
    permission(MEETING_BOOKING_OBJECT_UNIVERSAL_IDENTIFIER, true),
    permission(COMPANY_ALLOCATION_OBJECT_UNIVERSAL_IDENTIFIER, true),
    permission(COMPANYOWNERSHIP_OBJECT_ID, true),
    permission(OUTREACHFOLLOWUP_OBJECT_ID, true),
    permission(CORGI_CRM_LEAD_ASSIGNMENT_OBJECT_UNIVERSAL_IDENTIFIER, true),
    // Raising a follow-up task from an outreach activity writes both the task
    // and the target row that links it to the company. Without these the
    // trigger runs, is refused, and the follow-up silently never appears.
    permission(
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.task.universalIdentifier,
      true,
    ),
    permission(
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.taskTarget.universalIdentifier,
      true,
    ),
  ],
  fieldPermissions: [],
  permissionFlagUniversalIdentifiers: [],
  rowLevelPermissionPredicateGroups: [],
  rowLevelPermissionPredicates: [],
});
