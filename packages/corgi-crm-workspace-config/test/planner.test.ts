import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ADDRESS_STATE_SUBFIELD,
  buildApprovedWholesalerTerritoryAssignments,
  buildTerritoryProjectionPlan,
  buildWholesalerTerritoryPlan,
  buildWorkspaceConfigPlan,
  type WorkspaceConfigSnapshot,
  type WorkspaceMetadataObject,
} from '../src/planner.ts';
import { workspaceConfigFixture } from './workspace-config-fixture.ts';

const object = (
  nameSingular: string,
  fieldNames: Array<[string, string]> = [],
): WorkspaceMetadataObject => ({
  id: `${nameSingular}-object-id`,
  nameSingular,
  namePlural: nameSingular === 'person' ? 'people' : `${nameSingular}s`,
  // Every production object reports a label identifier, and the metadata API
  // refuses a view field for it. Omitting it here hid a planner defect that
  // stopped the whole rollout on its first apply.
  ...(fieldNames.some(([name]) => name === 'name')
    ? { labelIdentifierFieldMetadataId: `${nameSingular}-name-field-id` }
    : {}),
  fields: fieldNames.map(([name, type]) => ({
    id: `${nameSingular}-${name}-field-id`,
    name,
    label:
      name === 'activityType'
        ? 'Activity Type'
        : name === 'followUpDate'
          ? 'Follow-up Date'
          : name === 'occurredAt'
            ? 'Occurred At'
            : name === 'company'
              ? 'Company'
              : name === 'contact'
                ? 'Contact'
                : name === 'wholesaler'
                  ? 'Wholesaler'
                  : name === 'notes'
                    ? 'Notes'
                    : name === 'emailBody'
                      ? 'Email body'
                      : name === 'dialerSourceKey'
                        ? 'Dialer source key'
                        : name === 'dialerOutcome'
                          ? 'Dialer outcome'
                          : name === 'callResult'
                            ? 'Call result'
                            : name === 'callDurationSeconds'
                              ? 'Call duration (seconds)'
                              : name === 'recordingUrl'
                                ? 'Recording URL'
                                : name === 'outcome'
                                  ? 'Outcome'
                                  : name,
    type,
  })),
});

const snapshot = (): WorkspaceConfigSnapshot => {
  const objects = [
    object('company', [
      ['name', 'FULL_NAME'],
      ['historicalOwner', 'RELATION'],
      ['address', 'ADDRESS'],
      ['phones', 'PHONES'],
      ['firmPhone', 'TEXT'],
      ['linkedinLink', 'LINKS'],
      ['leadStatus', 'TEXT'],
    ]),
    object('person', [
      ['name', 'FULL_NAME'],
      ['company', 'RELATION'],
      ['jobTitle', 'TEXT'],
      ['emails', 'EMAILS'],
      ['phones', 'PHONES'],
      ['city', 'TEXT'],
      ['stateRegion', 'TEXT'],
      ['postalCode', 'TEXT'],
      ['linkedinLink', 'LINKS'],
      ['notes', 'TEXT'],
      ['createdAt', 'DATE_TIME'],
    ]),
    object('wholesaler'),
    object('salesTeam'),
    object('teamMembership'),
    object('task', [
      ['title', 'TEXT'],
      ['status', 'SELECT'],
      ['taskTargets', 'RELATION'],
      ['dueAt', 'DATE_TIME'],
      ['assignee', 'RELATION'],
      ['bodyV2', 'RICH_TEXT_V2'],
    ]),
    object('outreachActivity', [
      ['name', 'TEXT'],
      ['company', 'RELATION'],
      ['contact', 'RELATION'],
      ['wholesaler', 'RELATION'],
      ['activityType', 'SELECT'],
      ['outcome', 'TEXT'],
      ['followUpDate', 'DATE'],
      ['occurredAt', 'DATE_TIME'],
      ['notes', 'TEXT'],
      ['emailBody', 'TEXT'],
      ['dialerSourceKey', 'TEXT'],
      ['dialerOutcome', 'TEXT'],
      ['callResult', 'TEXT'],
      ['callDurationSeconds', 'NUMBER'],
      ['recordingUrl', 'TEXT'],
      ['createdAt', 'DATE_TIME'],
    ]),
    object('workspaceMember'),
    object('importBatch'),
    // Appended, not inserted: the fixture indexes objects positionally below.
    object('companyAllocation'),
  ];
  const company = objects[0]!;
  const person = objects[1]!;
  const wholesaler = objects[2]!;
  const historicalOwner = company.fields.find(
    ({ name }) => name === 'historicalOwner',
  )!;
  historicalOwner.relationTargetObjectMetadataId = wholesaler.id;
  historicalOwner.settings = { relationType: 'MANY_TO_ONE' };
  const outreachActivity = objects[6]!;
  for (const [fieldName, targetObject] of [
    ['company', company],
    ['contact', person],
    ['wholesaler', wholesaler],
  ] as const) {
    const relationField = outreachActivity.fields.find(
      ({ name }) => name === fieldName,
    )!;
    relationField.relationTargetObjectMetadataId = targetObject.id;
    relationField.settings = { relationType: 'MANY_TO_ONE' };
  }
  const task = objects[5]!;
  const companyViewFields = company.fields.map((field, position) => ({
    id: `company-view-field-${position}`,
    fieldMetadataId: field.id,
    isVisible: true,
    position,
    size: 150,
  }));
  const personViewFields = person.fields.map((field, position) => ({
    id: `person-view-field-${position}`,
    fieldMetadataId: field.id,
    isVisible: true,
    position,
    size: 150,
  }));

  return {
    objects,
    views: [
      {
        id: 'company-index-view-id',
        universalIdentifier: 'company-index-view-universal-id',
        name: 'All Companies',
        objectMetadataId: company.id,
        type: 'TABLE',
        key: 'INDEX',
        icon: 'IconTable',
        position: 0,
        visibility: 'WORKSPACE',
        createdByUserWorkspaceId: null,
        viewFields: companyViewFields,
        viewFilters: [],
        viewSorts: [
          {
            id: 'old-company-sort-id',
            fieldMetadataId: company.fields[0]!.id,
            direction: 'DESC',
            subFieldName: null,
          },
        ],
      },
      {
        id: 'person-index-view-id',
        universalIdentifier: 'person-index-view-universal-id',
        name: 'All People',
        objectMetadataId: person.id,
        type: 'TABLE',
        key: 'INDEX',
        icon: 'IconTable',
        position: 1,
        visibility: 'WORKSPACE',
        createdByUserWorkspaceId: null,
        viewFields: personViewFields,
        viewFilters: [],
        viewSorts: [],
      },
      {
        id: 'assigned-to-me-view-id',
        universalIdentifier: '20202020-a007-4a07-8a07-ba5ca551aaed',
        name: 'Assigned to Me',
        objectMetadataId: task.id,
        type: 'TABLE',
        key: null,
        icon: 'IconUserCircle',
        position: 2,
        visibility: 'WORKSPACE',
        createdByUserWorkspaceId: null,
        viewFields: [],
        viewFilters: [
          {
            id: 'assignee-filter-id',
            fieldMetadataId: task.fields[4]!.id,
            operand: 'IS',
            value: {
              isCurrentWorkspaceMemberSelected: true,
              selectedRecordIds: [],
            },
            subFieldName: null,
          },
        ],
        viewSorts: [],
      },
    ],
    navigationMenuItems: [
      {
        id: 'companies-nav-id',
        type: 'OBJECT',
        userWorkspaceId: null,
        targetObjectMetadataId: company.id,
        viewId: null,
        folderId: null,
        position: 8,
      },
      {
        id: 'people-nav-id',
        type: 'OBJECT',
        userWorkspaceId: null,
        targetObjectMetadataId: objects[1]!.id,
        viewId: null,
        folderId: null,
        position: 9,
      },
      {
        id: 'tasks-nav-id',
        type: 'OBJECT',
        userWorkspaceId: null,
        targetObjectMetadataId: task.id,
        viewId: null,
        folderId: null,
        position: 10,
      },
      {
        id: 'import-batches-nav-id',
        type: 'OBJECT',
        userWorkspaceId: null,
        targetObjectMetadataId: objects[8]!.id,
        viewId: null,
        folderId: null,
        position: 11,
      },
    ],
  };
};

const addWorkspaceMemberRelation = (value: WorkspaceConfigSnapshot): void => {
  for (const objectName of ['company', 'person']) {
    value.objects
      .find(({ nameSingular }) => nameSingular === objectName)!
      .fields.push({
        id: `${objectName}-activeClient-field-id`,
        name: 'activeClient',
        label: 'Active client',
        type: 'BOOLEAN',
      });
  }
  const wholesaler = value.objects[2]!;
  const workspaceMember = value.objects[7]!;
  wholesaler.fields.push({
    id: 'wholesaler-workspaceMember-field-id',
    name: 'workspaceMember',
    label: 'Workspace Member',
    type: 'RELATION',
    relationTargetObjectMetadataId: workspaceMember.id,
    relationTargetFieldMetadataId:
      'workspaceMember-wholesalerProfiles-field-id',
    settings: { relationType: 'MANY_TO_ONE' },
  });
  wholesaler.fields.push({
    id: 'wholesaler-territory-field-id',
    name: 'territory',
    label: 'Territory',
    type: 'TEXT',
  });
  workspaceMember.fields.push({
    id: 'workspaceMember-wholesalerProfiles-field-id',
    name: 'wholesalerProfiles',
    label: 'Wholesaler Profiles',
    icon: 'IconUser',
    type: 'RELATION',
    relationTargetObjectMetadataId: wholesaler.id,
    relationTargetFieldMetadataId: 'wholesaler-workspaceMember-field-id',
    settings: { relationType: 'ONE_TO_MANY' },
  });
  workspaceMember.fields.push({
    id: 'workspaceMember-accentPalette-field-id',
    name: 'accentPalette',
    label: 'Accent palette',
    type: 'TEXT',
  });
};

test('projects State and ZIP from the native address for every company', () => {
  const plan = buildTerritoryProjectionPlan(
    [
      {
        id: 'company-1',
        updatedAt: '2026-09-08T00:00:00.000Z',
        address: {
          addressState: ' IL ',
          addressPostcode: '60601 ',
          addressCountry: 'US',
        },
        stateRegion: null,
        postalCode: null,
      },
      {
        id: 'company-2',
        updatedAt: '2026-09-08T00:00:00.000Z',
        address: {
          addressState: 'Ontario',
          addressPostcode: 'M5V 3A8',
          addressCountry: 'CA',
        },
        stateRegion: 'Ontario',
        postalCode: 'M5V 3A8',
      },
    ],
    2,
  );

  assert.deepEqual(plan.mutations, [
    {
      id: 'company-1',
      expectedUpdatedAt: '2026-09-08T00:00:00.000Z',
      data: { stateRegion: 'IL', postalCode: '60601' },
    },
  ]);
  assert.match(plan.companyIdentityHash, /^[a-f0-9]{64}$/);
  assert.match(plan.sourceProjectionHash, /^[a-f0-9]{64}$/);
  assert.match(plan.expectedProjectionHash, /^[a-f0-9]{64}$/);
});

test('assigns each approved member its territory deterministically', () => {
  const graceWorkspaceMemberId = '11111111-1111-4111-8111-111111111111';
  const secondWorkspaceMemberId = '22222222-2222-4222-8222-222222222222';
  const nashWorkspaceMemberId = '33333333-3333-4333-8333-333333333333';
  const wholesalers = [
    {
      id: 'grace-id',
      updatedAt: '2026-09-08T00:00:00.000Z',
      name: 'Names are not identity',
      workspaceMember: { id: graceWorkspaceMemberId },
      territory: null,
    },
    {
      id: 'second-id',
      updatedAt: '2026-09-08T00:00:00.000Z',
      name: 'Grace Nash',
      workspaceMember: { id: secondWorkspaceMemberId },
      territory: '  Chicago  ',
    },
    {
      id: 'nash-id',
      updatedAt: '2026-09-08T00:00:00.000Z',
      name: 'Nash Grace',
      workspaceMember: { id: nashWorkspaceMemberId },
      territory: 'Midwest',
    },
    {
      id: 'other-id',
      updatedAt: '2026-09-08T00:00:00.000Z',
      name: 'Taylor Smith',
      workspaceMember: {
        id: '44444444-4444-4444-8444-444444444444',
      },
      territory: 'West',
    },
  ];

  const plan = buildWholesalerTerritoryPlan(wholesalers, [
    { workspaceMemberId: graceWorkspaceMemberId, territory: 'Chicago' },
    { workspaceMemberId: secondWorkspaceMemberId, territory: 'Chicago' },
    { workspaceMemberId: nashWorkspaceMemberId, territory: 'Florida' },
  ]);

  assert.deepEqual(plan.mutations, [
    {
      id: 'grace-id',
      expectedUpdatedAt: '2026-09-08T00:00:00.000Z',
      data: { territory: 'Chicago' },
    },
    {
      id: 'nash-id',
      expectedUpdatedAt: '2026-09-08T00:00:00.000Z',
      data: { territory: 'Florida' },
    },
  ]);
  assert.equal(plan.wholesalerCount, 4);
  assert.match(plan.wholesalerIdentityHash, /^[a-f0-9]{64}$/);
  assert.match(plan.expectedTerritoryHash, /^[a-f0-9]{64}$/);
});

test('builds approved territory assignments only from distinct immutable member IDs', () => {
  assert.deepEqual(
    buildApprovedWholesalerTerritoryAssignments({
      graceWorkspaceMemberId: '11111111-1111-4111-8111-111111111111',
      nashWorkspaceMemberId: '33333333-3333-4333-8333-333333333333',
    }),
    [
      {
        workspaceMemberId: '11111111-1111-4111-8111-111111111111',
        territory: 'Chicago',
      },
      {
        workspaceMemberId: '33333333-3333-4333-8333-333333333333',
        territory: 'Florida',
      },
    ],
  );
  assert.throws(
    () =>
      buildApprovedWholesalerTerritoryAssignments({
        graceWorkspaceMemberId: 'not-a-uuid',
        nashWorkspaceMemberId: '33333333-3333-4333-8333-333333333333',
      }),
    /identities are invalid/i,
  );
});

test('fails closed when immutable territory identities are missing, ambiguous, or reused', () => {
  const graceWorkspaceMemberId = '11111111-1111-4111-8111-111111111111';
  const secondWorkspaceMemberId = '22222222-2222-4222-8222-222222222222';
  const nashWorkspaceMemberId = '33333333-3333-4333-8333-333333333333';
  const assignments = [
    { workspaceMemberId: graceWorkspaceMemberId, territory: 'Chicago' },
    { workspaceMemberId: secondWorkspaceMemberId, territory: 'Chicago' },
    { workspaceMemberId: nashWorkspaceMemberId, territory: 'Florida' },
  ];
  const record = (id: string, workspaceMemberId: string) => ({
    id,
    name: 'Mutable display name',
    updatedAt: '2026-09-08T00:00:00.000Z',
    workspaceMember: { id: workspaceMemberId },
  });

  assert.throws(
    () =>
      buildWholesalerTerritoryPlan(
        [
          record('second', secondWorkspaceMemberId),
          record('nash', nashWorkspaceMemberId),
        ],
        assignments,
      ),
    /exactly one/i,
  );
  assert.throws(
    () =>
      buildWholesalerTerritoryPlan(
        [
          record('grace-1', graceWorkspaceMemberId),
          record('grace-2', graceWorkspaceMemberId),
          record('second', secondWorkspaceMemberId),
          record('nash', nashWorkspaceMemberId),
        ],
        assignments,
      ),
    /linked workspace member/i,
  );
  assert.throws(
    () =>
      buildWholesalerTerritoryPlan(
        [
          record('grace', graceWorkspaceMemberId),
          record('second', secondWorkspaceMemberId),
          record('nash', nashWorkspaceMemberId),
        ],
        [assignments[0]!, assignments[0]!, assignments[2]!],
      ),
    /assignment identities/i,
  );
});

test('fails before mutation when company coverage is not exact', () => {
  assert.throws(
    () =>
      buildTerritoryProjectionPlan(
        [
          {
            id: 'company-1',
            updatedAt: '2026-09-08T00:00:00.000Z',
            address: {},
          },
        ],
        2,
      ),
    /company count/i,
  );
});

test('bootstraps territory fields before planning the exact sales layout', () => {
  const value = snapshot();
  value.objects[6]!.fields = value.objects[6]!.fields.filter(
    ({ name }) => name !== 'emailBody',
  );
  const firstPlan = buildWorkspaceConfigPlan(value);

  assert.deepEqual(
    firstPlan.metadataFieldsToCreate.map(({ name, label, type }) => ({
      name,
      label,
      type,
    })),
    [
      { name: 'stateRegion', label: 'State', type: 'TEXT' },
      { name: 'postalCode', label: 'ZIP Code', type: 'TEXT' },
      { name: 'activeClient', label: 'Active client', type: 'BOOLEAN' },
      { name: 'activeClient', label: 'Active client', type: 'BOOLEAN' },
      { name: 'accentPalette', label: 'Accent palette', type: 'TEXT' },
      {
        name: 'territory',
        label: 'Territory',
        type: 'TEXT',
      },
      {
        name: 'emailBody',
        label: 'Email body',
        type: 'TEXT',
      },
      {
        name: 'workspaceMember',
        label: 'Workspace Member',
        type: 'RELATION',
      },
    ],
  );
  assert.equal(firstPlan.layout, null);
});

test('bootstraps native company phones and dialer projection fields before layout', () => {
  const value = snapshot();
  value.objects[0]!.fields = value.objects[0]!.fields.filter(
    ({ name }) => name !== 'phones',
  );
  const dialerFieldNames = new Set([
    'dialerSourceKey',
    'dialerOutcome',
    'callResult',
    'callDurationSeconds',
    'recordingUrl',
  ]);
  value.objects[6]!.fields = value.objects[6]!.fields.filter(
    ({ name }) => !dialerFieldNames.has(name),
  );

  const plan = buildWorkspaceConfigPlan(value);

  assert.deepEqual(
    plan.metadataFieldsToCreate
      .filter(({ name }) => name === 'phones' || dialerFieldNames.has(name))
      .map(({ name, label, type }) => ({ name, label, type })),
    [
      { name: 'phones', label: 'Phones', type: 'PHONES' },
      { name: 'dialerSourceKey', label: 'Dialer source key', type: 'TEXT' },
      { name: 'dialerOutcome', label: 'Dialer outcome', type: 'TEXT' },
      { name: 'callResult', label: 'Call result', type: 'TEXT' },
      {
        name: 'callDurationSeconds',
        label: 'Call duration (seconds)',
        type: 'NUMBER',
      },
      { name: 'recordingUrl', label: 'Recording URL', type: 'TEXT' },
    ],
  );
  assert.equal(plan.layout, null);
});

test('converges navigation, Follow-ups, company fields, and state sorting', () => {
  const value = snapshot();
  const company = value.objects[0]!;
  company.fields.push(
    {
      id: 'company-stateRegion-field-id',
      name: 'stateRegion',
      label: 'State',
      type: 'TEXT',
    },
    {
      id: 'company-postalCode-field-id',
      name: 'postalCode',
      label: 'ZIP Code',
      type: 'TEXT',
    },
  );
  addWorkspaceMemberRelation(value);

  const plan = buildWorkspaceConfigPlan(value);
  assert.ok(plan.layout);
  assert.deepEqual(plan.layout.visibleCompanyFieldNames, [
    'name',
    'activeClient',
    'historicalOwner',
    'stateRegion',
    'postalCode',
    'address',
    'phones',
    'firmPhone',
    'linkedinLink',
    'leadStatus',
  ]);
  assert.deepEqual(plan.layout.visiblePersonFieldNames, [
    'name',
    'activeClient',
    'company',
    'jobTitle',
    'emails',
    'phones',
    'city',
    'stateRegion',
    'linkedinLink',
    'notes',
  ]);
  assert.ok(
    plan.layout.viewFieldUpdates.some(
      ({ id, update }) => id === 'person-view-field-7' && !update.isVisible,
    ),
  );
  assert.ok(
    plan.layout.viewFieldUpdates.some(
      ({ id, update }) =>
        id === 'person-view-field-1' &&
        update.position === 2 &&
        update.size === 210,
    ),
  );
  assert.deepEqual(plan.layout.viewSortsToCreate, [
    {
      id: 'c0671000-0000-4000-8000-000000000004',
      fieldMetadataId: 'company-address-field-id',
      viewId: 'company-index-view-id',
      direction: 'ASC',
      subFieldName: ADDRESS_STATE_SUBFIELD,
    },
    {
      id: 'c0671000-0000-4000-8000-000000000005',
      fieldMetadataId: 'outreachActivity-followUpDate-field-id',
      viewId: 'c0671000-0000-4000-8000-000000000001',
      direction: 'ASC',
    },
  ]);
  assert.deepEqual(
    plan.layout.navigationItemsToCreate.map(({ type, position }) => ({
      type,
      position,
    })),
    // Sales teams lost its sidebar slot; allocations gained one.
    [
      { type: 'OBJECT', position: 1 },
      { type: 'VIEW', position: 2 },
      { type: 'OBJECT', position: 6 },
      { type: 'OBJECT', position: 7 },
    ],
  );
  assert.deepEqual(plan.layout.navigationItemIdsToDelete, []);
  assert.deepEqual(plan.layout.viewUpdates, []);
  assert.deepEqual(plan.layout.viewsToCreate, [
    {
      id: 'c0671000-0000-4000-8000-000000000001',
      universalIdentifier: 'c0671000-0000-4000-8000-000000000006',
      name: 'Follow-ups',
      objectMetadataId: 'outreachActivity-object-id',
      type: 'TABLE',
      icon: 'IconChecklist',
      position: 2,
      visibility: 'WORKSPACE',
    },
  ]);
  assert.deepEqual(plan.layout.viewFiltersToCreate, [
    {
      id: 'c0671000-0000-4000-8000-000000000002',
      fieldMetadataId: 'outreachActivity-followUpDate-field-id',
      viewId: 'c0671000-0000-4000-8000-000000000001',
      operand: 'IS_NOT_EMPTY',
      value: '',
    },
  ]);
  assert.deepEqual(
    plan.layout.viewFieldsToCreate
      .filter(({ viewId }) => viewId === 'c0671000-0000-4000-8000-000000000001')
      .map(({ fieldMetadataId, position }) => ({ fieldMetadataId, position })),
    // 'name' is the label identifier, which Twenty renders as the record chip
    // and refuses as a view field, so it is planned out and the remaining
    // columns close the gap.
    [
      'activityType',
      'company',
      'contact',
      'wholesaler',
      'occurredAt',
      'outcome',
      'emailBody',
      'dialerOutcome',
      'callResult',
      'callDurationSeconds',
      'recordingUrl',
      'followUpDate',
      'notes',
    ].map((name, position) => ({
      fieldMetadataId: `outreachActivity-${name}-field-id`,
      position,
    })),
  );
});

test('preserves unrelated application fields and keeps email body on the outreach record page', () => {
  const value = workspaceConfigFixture();
  const company = value.objects.find(
    ({ nameSingular }) => nameSingular === 'company',
  )!;
  const outreachActivity = value.objects.find(
    ({ nameSingular }) => nameSingular === 'outreachActivity',
  )!;
  Object.assign(company, { applicationId: 'standard-application-id' });
  Object.assign(outreachActivity, {
    applicationId: 'outreach-application-id',
  });

  const thirteenFFirmId = {
    id: 'company-thirteen-f-firm-id-field-id',
    name: 'thirteenFFirmId',
    label: '13F Firm ID',
    type: 'TEXT',
    applicationId: 'thirteen-f-application-id',
  };
  company.fields.push(thirteenFFirmId);
  value.views
    .find(
      ({ objectMetadataId, key }) =>
        objectMetadataId === company.id && key === 'INDEX',
    )!
    .viewFields.push({
      id: 'company-thirteen-f-view-field-id',
      fieldMetadataId: thirteenFFirmId.id,
      isVisible: true,
      position: 73,
      size: 180,
    });

  const noteTargets = {
    id: 'outreachActivity-noteTargets-field-id',
    name: 'noteTargets',
    label: 'Note targets',
    type: 'RELATION',
    applicationId: 'outreach-application-id',
  };
  outreachActivity.fields.push(noteTargets);
  const emailBody = outreachActivity.fields.find(
    ({ name }) => name === 'emailBody',
  )!;
  Object.assign(emailBody, { applicationId: 'outreach-application-id' });
  value.views.push(
    {
      id: 'all-outreach-activities-view-id',
      universalIdentifier: 'all-outreach-activities-view-universal-id',
      name: 'All Outreach Activities',
      objectMetadataId: outreachActivity.id,
      type: 'TABLE',
      key: 'INDEX',
      icon: 'IconTable',
      position: 0,
      visibility: 'WORKSPACE',
      createdByUserWorkspaceId: null,
      viewFields: [
        {
          id: 'all-outreach-email-body-view-field-id',
          fieldMetadataId: emailBody.id,
          isVisible: true,
          position: 6,
          size: 600,
        },
        {
          id: 'all-outreach-note-targets-view-field-id',
          fieldMetadataId: noteTargets.id,
          isVisible: true,
          position: 28,
          size: 100,
        },
      ],
      viewFilters: [],
      viewSorts: [],
    },
    {
      id: 'outreach-record-page-fields-view-id',
      universalIdentifier: 'outreach-record-page-fields-universal-id',
      name: 'Outreach Activity Record Page Fields',
      objectMetadataId: outreachActivity.id,
      type: 'FIELDS_WIDGET',
      key: null,
      icon: 'IconList',
      position: 0,
      visibility: 'WORKSPACE',
      createdByUserWorkspaceId: null,
      viewFields: [
        {
          id: 'record-page-email-body-view-field-id',
          fieldMetadataId: emailBody.id,
          isVisible: true,
          position: 23,
          size: 180,
        },
      ],
      viewFilters: [],
      viewSorts: [],
    },
  );

  const plan = buildWorkspaceConfigPlan(value);
  assert.ok(plan.layout);
  const updatedIds = new Set(plan.layout.viewFieldUpdates.map(({ id }) => id));
  assert.equal(updatedIds.has('company-thirteen-f-view-field-id'), false);
  assert.equal(
    updatedIds.has('all-outreach-note-targets-view-field-id'),
    false,
  );
  assert.equal(updatedIds.has('all-outreach-email-body-view-field-id'), false);
  assert.equal(updatedIds.has('record-page-email-body-view-field-id'), false);

  const hiddenEmailBody = structuredClone(value);
  hiddenEmailBody.views
    .find(({ id }) => id === 'outreach-record-page-fields-view-id')!
    .viewFields.find(
      ({ id }) => id === 'record-page-email-body-view-field-id',
    )!.isVisible = false;
  const hiddenPlan = buildWorkspaceConfigPlan(hiddenEmailBody);
  assert.ok(hiddenPlan.layout);
  assert.deepEqual(
    hiddenPlan.layout.viewFieldUpdates.find(
      ({ id }) => id === 'record-page-email-body-view-field-id',
    ),
    {
      id: 'record-page-email-body-view-field-id',
      update: { isVisible: true },
    },
  );
});

test('adds and reorders email body only in workspace-owned outreach activity tables', () => {
  const value = workspaceConfigFixture();
  const outreachActivity = value.objects.find(
    ({ nameSingular }) => nameSingular === 'outreachActivity',
  )!;
  const emailBody = outreachActivity.fields.find(
    ({ name }) => name === 'emailBody',
  )!;
  value.views.push(
    {
      id: 'outreach-table-missing-email-body-id',
      universalIdentifier: 'outreach-table-missing-email-body-universal-id',
      name: 'All Outreach Activities',
      objectMetadataId: outreachActivity.id,
      type: 'TABLE',
      key: 'INDEX',
      icon: 'IconTable',
      position: 0,
      visibility: 'WORKSPACE',
      createdByUserWorkspaceId: null,
      viewFields: [],
      viewFilters: [],
      viewSorts: [],
    },
    {
      id: 'outreach-table-stale-email-body-id',
      universalIdentifier: 'outreach-table-stale-email-body-universal-id',
      name: 'Recent Outreach Activities',
      objectMetadataId: outreachActivity.id,
      type: 'TABLE',
      key: null,
      icon: 'IconTable',
      position: 1,
      visibility: 'WORKSPACE',
      createdByUserWorkspaceId: null,
      viewFields: [
        {
          id: 'stale-email-body-view-field-id',
          fieldMetadataId: emailBody.id,
          isVisible: false,
          position: 29,
          size: 180,
        },
      ],
      viewFilters: [],
      viewSorts: [],
    },
    {
      id: 'personal-outreach-table-id',
      universalIdentifier: 'personal-outreach-table-universal-id',
      name: 'My Outreach Activities',
      objectMetadataId: outreachActivity.id,
      type: 'TABLE',
      key: null,
      icon: 'IconTable',
      position: 2,
      visibility: 'WORKSPACE',
      createdByUserWorkspaceId: 'personal-view-owner-id',
      viewFields: [
        {
          id: 'personal-email-body-view-field-id',
          fieldMetadataId: emailBody.id,
          isVisible: false,
          position: 29,
          size: 180,
        },
      ],
      viewFilters: [],
      viewSorts: [],
    },
  );

  const plan = buildWorkspaceConfigPlan(value);
  assert.ok(plan.layout);
  assert.deepEqual(
    plan.layout.viewFieldsToCreate.find(
      ({ fieldMetadataId, viewId }) =>
        fieldMetadataId === emailBody.id &&
        viewId === 'outreach-table-missing-email-body-id',
    ),
    {
      fieldMetadataId: emailBody.id,
      viewId: 'outreach-table-missing-email-body-id',
      isVisible: true,
      position: 6,
      size: 600,
    },
  );
  assert.deepEqual(
    plan.layout.viewFieldUpdates.find(
      ({ id }) => id === 'stale-email-body-view-field-id',
    ),
    {
      id: 'stale-email-body-view-field-id',
      update: { isVisible: true, position: 6, size: 600 },
    },
  );
  assert.equal(
    plan.layout.viewFieldUpdates.some(
      ({ id }) => id === 'personal-email-body-view-field-id',
    ),
    false,
  );

  const converged = structuredClone(value);
  converged.views
    .find(({ id }) => id === 'outreach-table-missing-email-body-id')!
    .viewFields.push({
      id: 'created-email-body-view-field-id',
      fieldMetadataId: emailBody.id,
      isVisible: true,
      position: 6,
      size: 600,
    });
  Object.assign(
    converged.views
      .find(({ id }) => id === 'outreach-table-stale-email-body-id')!
      .viewFields.find(({ id }) => id === 'stale-email-body-view-field-id')!,
    { isVisible: true, position: 6, size: 600 },
  );
  const convergedPlan = buildWorkspaceConfigPlan(converged);
  assert.ok(convergedPlan.layout);
  assert.equal(
    convergedPlan.layout.viewFieldsToCreate.some(
      ({ fieldMetadataId, viewId }) =>
        fieldMetadataId === emailBody.id &&
        viewId === 'outreach-table-missing-email-body-id',
    ),
    false,
  );
  assert.equal(
    convergedPlan.layout.viewFieldUpdates.some(({ id }) =>
      [
        'created-email-body-view-field-id',
        'stale-email-body-view-field-id',
        'personal-email-body-view-field-id',
      ].includes(id),
    ),
    false,
  );
});

test('never adopts or rewrites user-owned Follow-ups views', () => {
  const incompatible = snapshot();
  incompatible.objects[0]!.fields.push({
    id: 'bad-state-id',
    name: 'stateRegion',
    label: 'State',
    type: 'NUMBER',
  });
  assert.throws(
    () => buildWorkspaceConfigPlan(incompatible),
    /stateRegion.*TEXT/i,
  );

  const ambiguousFollowUps = snapshot();
  ambiguousFollowUps.objects[0]!.fields.push(
    {
      id: 'company-stateRegion-field-id',
      name: 'stateRegion',
      label: 'State',
      type: 'TEXT',
    },
    {
      id: 'company-postalCode-field-id',
      name: 'postalCode',
      label: 'ZIP Code',
      type: 'TEXT',
    },
  );
  addWorkspaceMemberRelation(ambiguousFollowUps);
  const outreachActivity = ambiguousFollowUps.objects[6]!;
  const emptyView = (id: string) => ({
    id,
    universalIdentifier: `${id}-universal`,
    name: 'Follow-ups',
    objectMetadataId: outreachActivity.id,
    type: 'TABLE',
    key: null,
    icon: 'IconChecklist',
    position: 2,
    visibility: 'WORKSPACE',
    createdByUserWorkspaceId: null,
    viewFields: [],
    viewFilters: [],
    viewSorts: [],
  });
  ambiguousFollowUps.views.push(
    emptyView('follow-up-a'),
    emptyView('follow-up-b'),
  );
  const namedPlan = buildWorkspaceConfigPlan(ambiguousFollowUps);
  assert.ok(namedPlan.layout);
  assert.equal(namedPlan.layout.viewsToCreate.length, 1);
  assert.deepEqual(namedPlan.layout.viewUpdates, []);

  const managedIdUserView = structuredClone(ambiguousFollowUps);
  managedIdUserView.views[2] = {
    ...emptyView('c0671000-0000-4000-8000-000000000001'),
    universalIdentifier: 'c0671000-0000-4000-8000-000000000006',
    createdByUserWorkspaceId: 'another-user-workspace-id',
  };
  assert.throws(
    () => buildWorkspaceConfigPlan(managedIdUserView),
    /workspace-owned/i,
  );

  const wrongUniversalIdentifier = structuredClone(managedIdUserView);
  wrongUniversalIdentifier.views[2]!.createdByUserWorkspaceId = null;
  wrongUniversalIdentifier.views[2]!.universalIdentifier =
    '99999999-9999-4999-8999-999999999999';
  assert.throws(
    () => buildWorkspaceConfigPlan(wrongUniversalIdentifier),
    /managed.*identity/i,
  );

  const privateManagedView = structuredClone(managedIdUserView);
  privateManagedView.views[2]!.createdByUserWorkspaceId = null;
  privateManagedView.views[2]!.visibility = 'UNLISTED';
  assert.throws(
    () => buildWorkspaceConfigPlan(privateManagedView),
    /workspace table/i,
  );
});

test('requires the exact quick-log scalar field types before planning mutations', () => {
  for (const [fieldName, expectedType] of [
    ['activityType', 'SELECT'],
    ['outcome', 'TEXT'],
    ['notes', 'TEXT'],
    ['emailBody', 'TEXT'],
    ['dialerSourceKey', 'TEXT'],
    ['dialerOutcome', 'TEXT'],
    ['callResult', 'TEXT'],
    ['callDurationSeconds', 'NUMBER'],
    ['recordingUrl', 'TEXT'],
    ['occurredAt', 'DATE_TIME'],
    ['followUpDate', 'DATE'],
  ] as const) {
    const value = snapshot();
    const field = value.objects[6]!.fields.find(
      ({ name }) => name === fieldName,
    )!;
    field.type = 'INCOMPATIBLE';

    assert.throws(
      () => buildWorkspaceConfigPlan(value),
      new RegExp(`${fieldName}.*${expectedType}`, 'i'),
    );
  }

  const missingActivityType = snapshot();
  missingActivityType.objects[6]!.fields =
    missingActivityType.objects[6]!.fields.filter(
      ({ name }) => name !== 'activityType',
    );
  const bootstrapPlan = buildWorkspaceConfigPlan(missingActivityType);
  const activityType = bootstrapPlan.metadataFieldsToCreate.find(
    ({ name }) => name === 'activityType',
  )!;
  assert.equal(activityType.type, 'SELECT');
  assert.equal(activityType.options?.length, 5);
  assert.equal(bootstrapPlan.layout, null);
});

test('requires exact quick-log MANY_TO_ONE relation targets and cardinality', () => {
  for (const [fieldName, targetObjectName] of [
    ['company', 'company'],
    ['contact', 'person'],
    ['wholesaler', 'wholesaler'],
  ] as const) {
    const wrongTarget = snapshot();
    const wrongTargetField = wrongTarget.objects[6]!.fields.find(
      ({ name }) => name === fieldName,
    )!;
    wrongTargetField.relationTargetObjectMetadataId =
      'workspaceMember-object-id';
    assert.throws(
      () => buildWorkspaceConfigPlan(wrongTarget),
      new RegExp(`${fieldName}.*MANY_TO_ONE.*${targetObjectName}`, 'i'),
    );

    const wrongCardinality = snapshot();
    const wrongCardinalityField = wrongCardinality.objects[6]!.fields.find(
      ({ name }) => name === fieldName,
    )!;
    wrongCardinalityField.settings = { relationType: 'ONE_TO_MANY' };
    assert.throws(
      () => buildWorkspaceConfigPlan(wrongCardinality),
      new RegExp(`${fieldName}.*MANY_TO_ONE.*${targetObjectName}`, 'i'),
    );
  }
});

test('converges historicalOwner label without renaming its compatible field', () => {
  const value = snapshot();
  const historicalOwner = value.objects[0]!.fields.find(
    ({ name }) => name === 'historicalOwner',
  )!;

  const plan = buildWorkspaceConfigPlan(value);
  assert.deepEqual(
    plan.metadataFieldsToUpdate.find(({ id }) => id === historicalOwner.id),
    { id: historicalOwner.id, label: 'Wholesaler' },
  );
  assert.equal(historicalOwner.name, 'historicalOwner');

  historicalOwner.label = 'Wholesaler';
  const convergedPlan = buildWorkspaceConfigPlan(value);
  assert.equal(
    convergedPlan.metadataFieldsToUpdate.some(
      ({ id }) => id === historicalOwner.id,
    ),
    false,
  );
});

test('rejects an incompatible historicalOwner relation before planning mutations', () => {
  for (const mutate of [
    (value: WorkspaceConfigSnapshot) => {
      value.objects[0]!.fields.find(
        ({ name }) => name === 'historicalOwner',
      )!.type = 'TEXT';
    },
    (value: WorkspaceConfigSnapshot) => {
      value.objects[0]!.fields.find(
        ({ name }) => name === 'historicalOwner',
      )!.relationTargetObjectMetadataId = 'person-object-id';
    },
    (value: WorkspaceConfigSnapshot) => {
      value.objects[0]!.fields.find(
        ({ name }) => name === 'historicalOwner',
      )!.settings = { relationType: 'ONE_TO_MANY' };
    },
  ]) {
    const value = snapshot();
    mutate(value);
    assert.throws(
      () => buildWorkspaceConfigPlan(value),
      /historicalOwner.*MANY_TO_ONE.*wholesaler/i,
    );
  }
});

test('converges company and Follow-ups column widths', () => {
  const value = snapshot();
  value.objects[0]!.fields.push(
    {
      id: 'company-stateRegion-field-id',
      name: 'stateRegion',
      label: 'State',
      type: 'TEXT',
    },
    {
      id: 'company-postalCode-field-id',
      name: 'postalCode',
      label: 'ZIP Code',
      type: 'TEXT',
    },
  );
  addWorkspaceMemberRelation(value);
  const outreachActivity = value.objects[6]!;
  value.views.push({
    id: 'c0671000-0000-4000-8000-000000000001',
    universalIdentifier: 'c0671000-0000-4000-8000-000000000006',
    name: 'Follow-ups',
    objectMetadataId: outreachActivity.id,
    type: 'TABLE',
    key: null,
    icon: 'IconChecklist',
    position: 8,
    visibility: 'WORKSPACE',
    createdByUserWorkspaceId: null,
    viewFields: outreachActivity.fields.map((field, position) => ({
      id: `existing-follow-up-field-${position}`,
      fieldMetadataId: field.id,
      isVisible: true,
      position,
      size: 99,
    })),
    viewFilters: [],
    viewSorts: [],
  });

  const plan = buildWorkspaceConfigPlan(value);
  assert.ok(plan.layout);
  assert.deepEqual(plan.layout.viewUpdates, [
    {
      id: 'c0671000-0000-4000-8000-000000000001',
      update: { position: 2 },
    },
  ]);
  assert.deepEqual(
    plan.layout.viewFieldUpdates
      .filter(
        ({ id, update }) =>
          id.startsWith('existing-follow-up-field-') &&
          update.size !== undefined,
      )
      .map(({ id, update }) => ({ id, size: update.size })),
    outreachActivity.fields
      // 'name' is the label identifier, so it is not a managed column and its
      // existing view field is hidden rather than resized.
      .filter((field) =>
        [
          'activityType',
          'company',
          'contact',
          'wholesaler',
          'outcome',
          'emailBody',
          'dialerOutcome',
          'callResult',
          'callDurationSeconds',
          'recordingUrl',
          'followUpDate',
          'occurredAt',
          'notes',
        ].includes(field.name),
      )
      .map((field) => ({
        id: `existing-follow-up-field-${outreachActivity.fields.indexOf(field)}`,
        size:
          field.name === 'company'
            ? 210
            : field.name === 'emailBody'
              ? 600
              : field.name === 'recordingUrl'
                ? 300
                : field.name === 'dialerOutcome' || field.name === 'callResult'
                  ? 180
                  : field.name === 'notes'
                    ? 250
                    : 150,
      })),
  );
  assert.ok(
    plan.layout.viewFieldUpdates.some(
      ({ id, update }) => id === 'company-view-field-2' && update.size === 250,
    ),
  );
});

test('creates the wholesaler workspace member relation with the exact contract', () => {
  const plan = buildWorkspaceConfigPlan(snapshot());
  const relation = plan.metadataFieldsToCreate.find(
    ({ name }) => name === 'workspaceMember',
  );

  assert.deepEqual(relation, {
    objectMetadataId: 'wholesaler-object-id',
    name: 'workspaceMember',
    label: 'Workspace Member',
    type: 'RELATION',
    relationCreationPayload: {
      targetObjectMetadataId: 'workspaceMember-object-id',
      targetFieldLabel: 'Wholesaler Profiles',
      targetFieldIcon: 'IconUser',
      type: 'MANY_TO_ONE',
    },
  });
});

test('resolves the wholesaler workspace member inverse when the REST DTO omits its id', () => {
  const value = snapshot();
  addWorkspaceMemberRelation(value);
  const sourceRelation = value.objects[2]!.fields.find(
    ({ name }) => name === 'workspaceMember',
  )!;
  delete sourceRelation.relationTargetFieldMetadataId;
  delete value.objects[7]!.fields[0]!.relationTargetFieldMetadataId;

  const plan = buildWorkspaceConfigPlan(value);

  assert.equal(
    plan.metadataFieldsToCreate.some(({ name }) => name === 'workspaceMember'),
    false,
  );
});

test('rejects a missing or ambiguous structural workspace member inverse', () => {
  for (const mutate of [
    (value: WorkspaceConfigSnapshot) => {
      value.objects[7]!.fields = [];
    },
    (value: WorkspaceConfigSnapshot) => {
      value.objects[7]!.fields.push({
        ...value.objects[7]!.fields[0]!,
        id: 'workspaceMember-otherWholesalerProfiles-field-id',
        name: 'otherWholesalerProfiles',
      });
    },
  ]) {
    const value = snapshot();
    addWorkspaceMemberRelation(value);
    const sourceRelation = value.objects[2]!.fields.find(
      ({ name }) => name === 'workspaceMember',
    )!;
    delete sourceRelation.relationTargetFieldMetadataId;
    mutate(value);

    assert.throws(
      () => buildWorkspaceConfigPlan(value),
      /workspaceMember relation and inverse contract are incompatible/i,
    );
  }
});

test('rejects an incompatible structurally resolved workspace member inverse', () => {
  const value = snapshot();
  addWorkspaceMemberRelation(value);
  const sourceRelation = value.objects[2]!.fields.find(
    ({ name }) => name === 'workspaceMember',
  )!;
  delete sourceRelation.relationTargetFieldMetadataId;
  value.objects[7]!.fields[0]!.settings = { relationType: 'MANY_TO_ONE' };

  assert.throws(
    () => buildWorkspaceConfigPlan(value),
    /workspaceMember relation and inverse contract are incompatible/i,
  );
});

test('rejects an inverse relation linked back to a different source field', () => {
  const value = snapshot();
  addWorkspaceMemberRelation(value);
  value.objects[7]!.fields[0]!.relationTargetFieldMetadataId =
    'wholesaler-otherWorkspaceMember-field-id';

  assert.throws(
    () => buildWorkspaceConfigPlan(value),
    /workspaceMember relation and inverse contract are incompatible/i,
  );
});

test('accepts the live activity SELECT and adds only manual client metadata', () => {
  const value = snapshot();
  value.objects[6]!.fields.find(({ name }) => name === 'activityType')!.type =
    'SELECT';
  const plan = buildWorkspaceConfigPlan(value);
  assert.deepEqual(
    plan.metadataFieldsToCreate.filter(({ name }) => name === 'activeClient'),
    [
      {
        objectMetadataId: 'company-object-id',
        name: 'activeClient',
        label: 'Active client',
        type: 'BOOLEAN',
        defaultValue: false,
      },
      {
        objectMetadataId: 'person-object-id',
        name: 'activeClient',
        label: 'Active client',
        type: 'BOOLEAN',
        defaultValue: false,
      },
    ],
  );
});
