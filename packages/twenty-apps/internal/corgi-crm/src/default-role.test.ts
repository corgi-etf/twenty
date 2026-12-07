import {
  COMPANYOWNERSHIP_OBJECT_ID,
  OUTREACHFOLLOWUP_OBJECT_ID,
} from 'src/modules/experience/experience-identifiers';
import { COMPANY_ALLOCATION_OBJECT_UNIVERSAL_IDENTIFIER } from 'src/modules/allocation/allocation-identifiers';
process.env.CORGI_CRM_LEAD_ASSIGNMENT_OBJECT_UNIVERSAL_IDENTIFIER =
  '55555555-5555-4555-8555-555555555555';
import { STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS } from 'twenty-sdk/define';
import { describe, expect, it } from 'vitest';

import { MEETING_BOOKING_OBJECT_UNIVERSAL_IDENTIFIER } from 'src/modules/meeting/meeting-identifiers';
import {
  TELEGRAM_DELIVERY_AUDIT_OBJECT_UNIVERSAL_IDENTIFIER,
  TELEGRAM_DELIVERY_OBJECT_UNIVERSAL_IDENTIFIER,
} from 'src/modules/telegram/telegram-persistence-identifiers';
import { DIALER_CALL_OBJECT_UNIVERSAL_IDENTIFIER } from 'src/modules/dialer/dialer-identifiers';

const WHOLESALER_OBJECT_ID = '33333333-3333-4333-8333-333333333333';
const OUTREACH_ACTIVITY_OBJECT_ID = '44444444-4444-4444-8444-444444444444';

process.env.CORGI_CRM_WHOLESALER_OBJECT_UNIVERSAL_IDENTIFIER =
  WHOLESALER_OBJECT_ID;
process.env.CORGI_CRM_OUTREACH_ACTIVITY_OBJECT_UNIVERSAL_IDENTIFIER =
  OUTREACH_ACTIVITY_OBJECT_ID;
const { default: defaultRole } = await import('src/default-role');

const permissionFor = (objectUniversalIdentifier: string) =>
  defaultRole.config.objectPermissions?.find(
    (permission) =>
      permission.objectUniversalIdentifier === objectUniversalIdentifier,
  );

describe('Corgi CRM function role', () => {
  it('disables global record and settings permissions', () => {
    expect(defaultRole.success).toBe(true);
    expect(defaultRole.config).toMatchObject({
      canReadAllObjectRecords: false,
      canUpdateAllObjectRecords: false,
      canSoftDeleteAllObjectRecords: false,
      canDestroyAllObjectRecords: false,
      canUpdateAllSettings: false,
      canAccessAllTools: false,
      canBeAssignedToAgents: false,
      canBeAssignedToUsers: false,
      canBeAssignedToApiKeys: false,
    });
    expect(defaultRole.config.permissionFlagUniversalIdentifiers).toEqual([]);
    expect(defaultRole.config.fieldPermissions).toEqual([]);
    expect(defaultRole.config.rowLevelPermissionPredicates).toEqual([]);
    expect(defaultRole.config.rowLevelPermissionPredicateGroups).toEqual([]);
  });

  it('reads only the fifteen required objects and writes only scoped operational data', () => {
    const readOnly = [
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
      DIALER_CALL_OBJECT_UNIVERSAL_IDENTIFIER,
    ];
    for (const objectUniversalIdentifier of readOnly) {
      expect(permissionFor(objectUniversalIdentifier)).toEqual({
        objectUniversalIdentifier,
        canReadObjectRecords: true,
        canUpdateObjectRecords: false,
        canSoftDeleteObjectRecords: false,
        canDestroyObjectRecords: false,
      });
    }
    for (const objectUniversalIdentifier of [
      COMPANYOWNERSHIP_OBJECT_ID,
      OUTREACHFOLLOWUP_OBJECT_ID,
      COMPANY_ALLOCATION_OBJECT_UNIVERSAL_IDENTIFIER,
      '55555555-5555-4555-8555-555555555555',
      WHOLESALER_OBJECT_ID,
      OUTREACH_ACTIVITY_OBJECT_ID,
      TELEGRAM_DELIVERY_OBJECT_UNIVERSAL_IDENTIFIER,
      TELEGRAM_DELIVERY_AUDIT_OBJECT_UNIVERSAL_IDENTIFIER,
      MEETING_BOOKING_OBJECT_UNIVERSAL_IDENTIFIER,
      // Writable so an outreach activity can raise its follow-up task and
      // link it to the company; still no delete of either.
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.task.universalIdentifier,
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.taskTarget.universalIdentifier,
    ]) {
      expect(permissionFor(objectUniversalIdentifier)).toEqual({
        objectUniversalIdentifier,
        canReadObjectRecords: true,
        canUpdateObjectRecords: true,
        canSoftDeleteObjectRecords: false,
        canDestroyObjectRecords: false,
      });
    }
    expect(defaultRole.config.objectPermissions).toHaveLength(15);
  });
});
