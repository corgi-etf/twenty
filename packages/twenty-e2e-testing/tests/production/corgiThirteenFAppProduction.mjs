import { appendFile, chmod } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

import {
  APPLICATION_ID,
  VERSION,
  WORKSPACE_ID,
  classifyDeploymentState,
} from './corgiThirteenFDeploymentState.mjs';

const API_URL = 'https://crm.corgiinvest.com';
const WORKSPACE_NAME = 'Corgi ETF';
const API_BASE_URL = 'https://admin.corgiinvest.com';
const CONFIGURED_WORKSPACE_ID = 'eabf5d9d-fc99-4acb-b160-710ecb1db996';
const COMPANY_OBJECT_ID = '20202020-b374-4779-a561-80086cb2e17f';
const COMPANY_FIELD_ID = '3e78cf66-c454-4c70-8ccc-d095eb5b0c20';
const PAGE_LAYOUT_ID = '6404c75f-c713-4db1-965d-6cf54178a18f';
const PAGE_TAB_ID = '2850638f-f58f-4af9-8d06-1e832a14dd33';
const PAGE_WIDGET_ID = '4ec5c18e-95ad-4848-8084-d2d41bd21ffc';
const NAVIGATION_ID = '9c000341-d6f3-48b8-9731-73c5c295eba3';
const COMPANY_COMMAND_ID = '55a697bc-c488-4471-93f5-ece5f58d37bb';
const WORKSPACE_FRONT_COMPONENT_ID = 'ee91c40f-759d-42bd-be49-43f0af07982b';
const COMPANY_FRONT_COMPONENT_ID = 'e202fe49-1d7f-4bb9-9bce-77f15a2322c0';
const COMPANY_PAGE_TAB_ID = '5df819c3-7851-4a51-86ab-29c5c9ed0830';
const COMPANY_PAGE_WIDGET_ID = '1a114f22-e99b-4ee2-8035-282e45b34c62';
const BROWSE_COMMAND_ID = '30be09c0-834c-4e7c-8896-fd8c323addc5';
const OPEN_LIST_FRONT_COMPONENT_ID = '30bc7089-576f-4224-8d68-1b317e9f6119';
const QUERY_LOGIC_FUNCTION_ID = 'a418e514-347d-4f63-a0bb-109bedddfdb1';
const ROLE_ID = '74e11c1b-ed63-4d94-bf2a-89db86edcf39';
const SECRET_APPLICATION_VARIABLE_MASK = '********';
const TARGET_TICKERS = ['CHYG', 'GPTZ'];
const TARGET_MAPPING_RELATIONSHIPS = new Set([
  'PEER_FUND',
  'REFERENCE_ASSET',
  'PORTFOLIO_CONSTITUENT',
  'SELF_FUND',
]);
const TARGET_MAPPING_SOURCES = new Set([
  'CURATED',
  'LEGACY_TAG',
  'COMPETITORS_MAP',
  'FUND_METADATA',
  'LATEST_HOLDINGS',
  'TWELVE_DATA_CATEGORY',
]);

const expectedApplicationVariableDisplayValue = (expectedValue, isSecret) => {
  if (!isSecret || expectedValue === '') {
    return expectedValue;
  }

  const visibleCharsCount = Math.min(5, Math.floor(expectedValue.length / 10));

  return `${expectedValue.slice(0, visibleCharsCount)}${SECRET_APPLICATION_VARIABLE_MASK}`;
};

const applicationVariableMatches = (variable, expectedValue, isSecret) =>
  variable?.isSecret === isSecret &&
  variable?.value ===
    expectedApplicationVariableDisplayValue(expectedValue, isSecret);

const requiredEnvironment = (name) => {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`${name} is required`);
  }

  return value;
};

const exactlyOne = (values, predicate, label) => {
  const matches = Array.isArray(values) ? values.filter(predicate) : [];

  if (matches.length !== 1) {
    throw new Error(`Expected one ${label}, found ${matches.length}`);
  }

  return matches[0];
};

const graphql = async ({ operationName, query, variables = {} }) => {
  const response = await fetch(`${API_URL}/metadata`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${requiredEnvironment('CORGI_CRM_API_KEY')}`,
      'Content-Type': 'application/json',
      Origin: API_URL,
    },
    body: JSON.stringify({ operationName, query, variables }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`${operationName} failed with HTTP ${response.status}`);
  }

  const body = await response.json();

  if (!body?.data || (Array.isArray(body.errors) && body.errors.length > 0)) {
    throw new Error(`${operationName} returned GraphQL errors or no data`);
  }

  return body.data;
};

const callInstalledAppRoute = async (path, body) => {
  const response = await fetch(`${API_URL}/s/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${requiredEnvironment('CORGI_CRM_API_KEY')}`,
      'Content-Type': 'application/json',
      Origin: API_URL,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`${path} failed with HTTP ${response.status}`);
  }

  return response.json();
};

const decimalInRange = (value, minimum, maximum, minimumExclusive = false) => {
  if (typeof value !== 'string' || value.trim() === '') return false;
  const parsed = Number(value);
  return (
    Number.isFinite(parsed) &&
    (minimumExclusive ? parsed > minimum : parsed >= minimum) &&
    parsed <= maximum
  );
};

const assertTargetMapping = (target, targetTicker) => {
  if (
    target?.targetTicker !== targetTicker ||
    target.mappingMode !== 'NORMALIZED_DICTIONARY' ||
    typeof target.mappingSetVersion !== 'string' ||
    target.mappingSetVersion.length === 0 ||
    !Array.isArray(target.comparableAssets) ||
    target.comparableAssets.length === 0 ||
    !Number.isSafeInteger(target.distinctComparableAssets) ||
    target.distinctComparableAssets < 1
  ) {
    throw new Error(`${targetTicker} target mapping contract is invalid`);
  }

  for (const asset of target.comparableAssets) {
    if (
      typeof asset?.securityId !== 'string' ||
      !TARGET_MAPPING_RELATIONSHIPS.has(asset.mappingRelationship) ||
      !TARGET_MAPPING_SOURCES.has(asset.mappingSource) ||
      !Number.isSafeInteger(asset.mappingRank) ||
      asset.mappingRank < 1 ||
      !decimalInRange(asset.mappingConfidence, 0, 1) ||
      !(
        asset.mappingWeightPercent === null ||
        decimalInRange(asset.mappingWeightPercent, 0, 100, true)
      ) ||
      typeof asset.mappingRationale !== 'string' ||
      asset.mappingRationale.length === 0
    ) {
      throw new Error(`${targetTicker} mapped asset provenance is invalid`);
    }
  }
  return target.comparableAssets.some(
    ({ mappingRelationship }) => mappingRelationship === 'PEER_FUND',
  );
};

const verifyIntelligenceContracts = async () => {
  let linkedMatch;

  for (const targetTicker of TARGET_TICKERS) {
    let cursor;
    let firstMatch;
    let peerFundHolderFound = false;

    for (let page = 0; page < 5; page += 1) {
      const holders = await callInstalledAppRoute('thirteen-f/query', {
        action: 'targetHolders',
        targetTicker,
        limit: 100,
        ...(cursor ? { cursor } : {}),
      });
      if (
        !holders ||
        !Array.isArray(holders.items) ||
        holders.items.length === 0 ||
        !Number.isSafeInteger(holders.totalCount) ||
        holders.totalCount < holders.items.length ||
        typeof holders.pageInfo?.hasNextPage !== 'boolean'
      ) {
        throw new Error(`${targetTicker} target holder contract is invalid`);
      }
      for (const match of holders.items) {
        peerFundHolderFound =
          assertTargetMapping(match, targetTicker) || peerFundHolderFound;
      }
      firstMatch ??= holders.items[0];
      if (targetTicker === 'CHYG') {
        linkedMatch ??= holders.items.find(
          ({ crmCompanyId }) => typeof crmCompanyId === 'string',
        );
      }
      if (
        !holders.pageInfo.hasNextPage ||
        (peerFundHolderFound && (targetTicker !== 'CHYG' || linkedMatch))
      ) {
        break;
      }
      if (typeof holders.pageInfo.endCursor !== 'string') {
        throw new Error(`${targetTicker} target holder cursor is invalid`);
      }
      cursor = holders.pageInfo.endCursor;
    }

    if (typeof firstMatch?.firmId !== 'string' || !peerFundHolderFound) {
      throw new Error(`${targetTicker} target holder result is invalid`);
    }

    const firmTargets = await callInstalledAppRoute('thirteen-f/query', {
      action: 'firmTargets',
      firmId: firstMatch.firmId,
    });
    const matchingTarget = Array.isArray(firmTargets)
      ? firmTargets.find((target) => target.targetTicker === targetTicker)
      : undefined;
    assertTargetMapping(matchingTarget, targetTicker);
  }

  if (typeof linkedMatch?.crmCompanyId !== 'string') {
    throw new Error('CHYG target holders contain no CRM-linked company');
  }
};

const assertTenant = (workspace) => {
  if (
    CONFIGURED_WORKSPACE_ID !== WORKSPACE_ID ||
    workspace?.id !== WORKSPACE_ID ||
    workspace?.displayName !== WORKSPACE_NAME
  ) {
    throw new Error('Production workspace identity changed');
  }
};

const readDeploymentState = async () => {
  const data = await graphql({
    operationName: 'ReadCorgiThirteenFDeploymentState',
    query: `query ReadCorgiThirteenFDeploymentState($applicationId: String!) {
      currentWorkspace { id displayName }
      findApplicationRegistrationByUniversalIdentifier(
        universalIdentifier: $applicationId
      ) {
        id universalIdentifier name sourceType latestAvailableVersion
        ownerWorkspaceId isListed
      }
      findManyApplications {
        id universalIdentifier version state applicationRegistrationId
      }
    }`,
    variables: { applicationId: APPLICATION_ID },
  });

  assertTenant(data.currentWorkspace);

  return {
    applications: data.findManyApplications ?? [],
    registration: data.findApplicationRegistrationByUniversalIdentifier,
  };
};

const precheck = async () => {
  const state = classifyDeploymentState(await readDeploymentState());
  const outputPath = requiredEnvironment('CORGI_THIRTEEN_F_OUTPUT_PATH');

  await appendFile(
    outputPath,
    [
      `mode=${state.mode}`,
      `publish=${state.publish}`,
      `install=${state.install}`,
      `upgrade=${state.upgrade}`,
      `fresh_install=${state.freshInstall}`,
      `registration_preexisting=${state.registrationPreexisting}`,
      '',
    ].join('\n'),
    { mode: 0o600 },
  );
  await chmod(outputPath, 0o600);
  console.log(
    `Corgi 13F deployment state: ${state.mode}; publish=${state.publish}; install=${state.install}; upgrade=${state.upgrade}`,
  );
};

const assertInstallableRegistration = async () => {
  const state = classifyDeploymentState(await readDeploymentState());

  if (state.mode !== 'registered') {
    throw new Error(
      `Expected exact installable Corgi 13F registration, found ${state.mode}`,
    );
  }

  console.log(
    `Exact owned private Corgi 13F v${VERSION} registration is installable`,
  );
};

const configure = async () => {
  const deployment = await readDeploymentState();
  const state = classifyDeploymentState(deployment);

  if (state.mode !== 'installed') {
    throw new Error(`Corgi 13F deployment is ${state.mode}, not installed`);
  }

  const application = exactlyOne(
    deployment.applications,
    ({ universalIdentifier }) => universalIdentifier === APPLICATION_ID,
    'installed Corgi 13F application',
  );
  const variables = new Map([
    ['CORGI_THIRTEEN_F_API_BASE_URL', API_BASE_URL],
    ['CORGI_THIRTEEN_F_WORKSPACE_ID', CONFIGURED_WORKSPACE_ID],
    [
      'CORGI_THIRTEEN_F_API_READ_TOKEN',
      requiredEnvironment('CORGI_THIRTEEN_F_API_READ_TOKEN'),
    ],
  ]);

  for (const [key, value] of variables) {
    const result = await graphql({
      operationName: 'ConfigureCorgiThirteenFApplicationVariable',
      query: `mutation ConfigureCorgiThirteenFApplicationVariable(
        $key: String!
        $value: String!
        $applicationId: UUID!
      ) {
        updateOneApplicationVariable(
          key: $key
          value: $value
          applicationId: $applicationId
        )
      }`,
      variables: { key, value, applicationId: application.id },
    });

    if (result.updateOneApplicationVariable !== true) {
      throw new Error('Corgi 13F application variable configuration failed');
    }
  }

  console.log('Corgi 13F application variables configured');
};

const verifyOnce = async () => {
  const state = classifyDeploymentState(await readDeploymentState());

  if (state.mode !== 'installed') {
    throw new Error(`Corgi 13F deployment is ${state.mode}, not installed`);
  }

  const applicationData = await graphql({
    operationName: 'VerifyCorgiThirteenFApplication',
    query: `query VerifyCorgiThirteenFApplication($applicationId: UUID!) {
      currentWorkspace { id displayName }
      findOneApplication(universalIdentifier: $applicationId) {
        id universalIdentifier version state defaultRoleId
        objects { id universalIdentifier applicationId }
        frontComponents {
          id universalIdentifier name applicationId
        }
        commandMenuItems {
          id universalIdentifier label availabilityType
          availabilityObjectMetadataId conditionalAvailabilityExpression
          frontComponentId applicationId
        }
        logicFunctions {
          id universalIdentifier name applicationId httpRouteTriggerSettings
        }
        applicationVariables { key value isSecret }
      }
    }`,
    variables: { applicationId: APPLICATION_ID },
  });

  assertTenant(applicationData.currentWorkspace);
  const application = applicationData.findOneApplication;

  if (
    application?.universalIdentifier !== APPLICATION_ID ||
    application.version !== VERSION ||
    application.state !== 'INSTALLED'
  ) {
    throw new Error('Corgi 13F application release is not installed');
  }
  if (!Array.isArray(application.objects) || application.objects.length !== 0) {
    throw new Error('Corgi 13F application owns unexpected custom objects');
  }

  const workspaceFrontComponent = exactlyOne(
    application.frontComponents,
    ({ universalIdentifier }) =>
      universalIdentifier === WORKSPACE_FRONT_COMPONENT_ID,
    '13F workspace front component',
  );
  const companyFrontComponent = exactlyOne(
    application.frontComponents,
    ({ universalIdentifier }) =>
      universalIdentifier === COMPANY_FRONT_COMPONENT_ID,
    'Company 13F front component',
  );
  const openListFrontComponent = exactlyOne(
    application.frontComponents,
    ({ universalIdentifier }) =>
      universalIdentifier === OPEN_LIST_FRONT_COMPONENT_ID,
    'Open 13F list front component',
  );
  if (
    application.frontComponents.length !== 3 ||
    workspaceFrontComponent.applicationId !== application.id ||
    workspaceFrontComponent.name !== '13F workspace' ||
    companyFrontComponent.applicationId !== application.id ||
    companyFrontComponent.name !== 'Company 13F holdings' ||
    openListFrontComponent.applicationId !== application.id ||
    openListFrontComponent.name !== 'Open 13F list'
  ) {
    throw new Error('Corgi 13F runtime front component set is incorrect');
  }

  const companyCommand = exactlyOne(
    application.commandMenuItems,
    ({ universalIdentifier }) => universalIdentifier === COMPANY_COMMAND_ID,
    'Company 13F command',
  );
  const commandAvailability =
    companyCommand.conditionalAvailabilityExpression?.replace(/\s+/g, '') ?? '';
  const browseCommand = exactlyOne(
    application.commandMenuItems,
    ({ universalIdentifier }) => universalIdentifier === BROWSE_COMMAND_ID,
    'Browse 13F list command',
  );
  if (
    application.commandMenuItems.length !== 2 ||
    companyCommand.applicationId !== application.id ||
    companyCommand.label !== 'View 13F holdings' ||
    companyCommand.availabilityType !== 'GLOBAL_OBJECT_CONTEXT' ||
    companyCommand.frontComponentId !== companyFrontComponent.id ||
    !commandAvailability.includes('someDefined(selectedRecords') ||
    !commandAvailability.includes('thirteenFFirmId') ||
    browseCommand.applicationId !== application.id ||
    browseCommand.label !== 'Browse 13F list' ||
    browseCommand.availabilityType !== 'GLOBAL_OBJECT_CONTEXT' ||
    browseCommand.frontComponentId !== openListFrontComponent.id
  ) {
    throw new Error('Corgi 13F runtime Company command is incorrect');
  }

  const logicFunction = exactlyOne(
    application.logicFunctions,
    ({ universalIdentifier }) =>
      universalIdentifier === QUERY_LOGIC_FUNCTION_ID,
    'Corgi 13F query function',
  );
  const httpRouteTriggerSettings = logicFunction.httpRouteTriggerSettings;
  if (
    application.logicFunctions.length !== 1 ||
    logicFunction.applicationId !== application.id ||
    logicFunction.name !== 'thirteen-f-query' ||
    !httpRouteTriggerSettings ||
    httpRouteTriggerSettings.path !== '/thirteen-f/query' ||
    httpRouteTriggerSettings.httpMethod !== 'POST' ||
    httpRouteTriggerSettings.isAuthRequired !== true
  ) {
    throw new Error('Corgi 13F runtime logic function is incorrect');
  }

  const expectedVariables = new Map([
    ['CORGI_THIRTEEN_F_API_BASE_URL', [API_BASE_URL, false]],
    [
      'CORGI_THIRTEEN_F_API_READ_TOKEN',
      [requiredEnvironment('CORGI_THIRTEEN_F_API_READ_TOKEN'), true],
    ],
    ['CORGI_THIRTEEN_F_WORKSPACE_ID', [CONFIGURED_WORKSPACE_ID, false]],
  ]);
  if (application.applicationVariables.length !== expectedVariables.size) {
    throw new Error('Corgi 13F application variable set is incorrect');
  }
  for (const [key, [expectedValue, isSecret]] of expectedVariables) {
    const variable = exactlyOne(
      application.applicationVariables,
      (candidate) => candidate.key === key,
      'configured Corgi 13F application variable',
    );
    if (!applicationVariableMatches(variable, expectedValue, isSecret)) {
      throw new Error(
        'Corgi 13F application variable configuration is incorrect',
      );
    }
  }

  const metadata = await graphql({
    operationName: 'VerifyCorgiThirteenFMetadata',
    query: `query VerifyCorgiThirteenFMetadata(
      $companyObjectId: UUID!
    ) {
      currentWorkspace { id displayName }
      companyObjects: objects(
        paging: { first: 2 }
        filter: { universalIdentifier: { eq: $companyObjectId } }
      ) {
        edges {
          node {
            id universalIdentifier
            fieldsList {
              id universalIdentifier name type applicationId
              isActive isNullable isUnique isUIEditable
            }
          }
        }
      }
      getPageLayouts(pageLayoutType: STANDALONE_PAGE) {
        id universalIdentifier applicationId name type
        tabs {
          id universalIdentifier applicationId title
          widgets {
            id universalIdentifier applicationId title type
            configuration {
              __typename
              ... on FrontComponentConfiguration {
                configurationType frontComponentId
              }
            }
          }
        }
      }
      navigationMenuItems {
        id applicationId pageLayoutId type name
      }
      getRoles {
        id universalIdentifier label
        canReadAllObjectRecords canUpdateAllObjectRecords
        canSoftDeleteAllObjectRecords canDestroyAllObjectRecords
        canUpdateAllSettings canAccessAllTools
        canBeAssignedToUsers canBeAssignedToAgents canBeAssignedToApiKeys
        permissionFlags { flag }
        objectPermissions { objectMetadataId }
        fieldPermissions { fieldMetadataId }
      }
    }`,
    variables: {
      companyObjectId: COMPANY_OBJECT_ID,
    },
  });

  const companyRecordPageLayoutsData = await graphql({
    operationName: 'VerifyCorgiThirteenFCompanyRecordPageLayouts',
    query: `query VerifyCorgiThirteenFCompanyRecordPageLayouts {
      currentWorkspace { id displayName }
      companyRecordPageLayouts: getPageLayouts(pageLayoutType: RECORD_PAGE) {
        id universalIdentifier applicationId name type
        tabs {
          id universalIdentifier applicationId title
          widgets {
            id universalIdentifier applicationId title type
            configuration {
              __typename
              ... on FrontComponentConfiguration {
                configurationType frontComponentId
              }
            }
          }
        }
      }
    }`,
  });

  assertTenant(metadata.currentWorkspace);
  assertTenant(companyRecordPageLayoutsData.currentWorkspace);

  const companyObject = exactlyOne(
    metadata.companyObjects?.edges?.map(({ node }) => node),
    ({ universalIdentifier }) => universalIdentifier === COMPANY_OBJECT_ID,
    'standard Company object',
  );
  const applicationFields = companyObject.fieldsList.filter(
    ({ applicationId }) => applicationId === application.id,
  );
  const field = exactlyOne(
    applicationFields,
    ({ universalIdentifier }) => universalIdentifier === COMPANY_FIELD_ID,
    'Company 13F field',
  );
  if (
    applicationFields.length !== 1 ||
    field.applicationId !== application.id ||
    field.name !== 'thirteenFFirmId' ||
    field.type !== 'TEXT' ||
    field.isActive !== true ||
    field.isNullable !== true ||
    field.isUnique !== true ||
    field.isUIEditable !== false
  ) {
    throw new Error('Corgi 13F runtime Company field is incorrect');
  }
  if (
    companyCommand.availabilityObjectMetadataId !== companyObject.id ||
    browseCommand.availabilityObjectMetadataId !== companyObject.id
  ) {
    throw new Error('Corgi 13F Company command targets the wrong object');
  }

  const applicationPageLayouts = metadata.getPageLayouts.filter(
    ({ applicationId }) => applicationId === application.id,
  );
  const pageLayout = exactlyOne(
    applicationPageLayouts,
    ({ universalIdentifier }) => universalIdentifier === PAGE_LAYOUT_ID,
    '13F standalone page layout',
  );
  const pageTab = exactlyOne(
    pageLayout.tabs,
    ({ universalIdentifier }) => universalIdentifier === PAGE_TAB_ID,
    '13F standalone page tab',
  );
  const pageWidget = exactlyOne(
    pageTab.widgets,
    ({ universalIdentifier }) => universalIdentifier === PAGE_WIDGET_ID,
    '13F standalone page widget',
  );
  if (
    applicationPageLayouts.length !== 1 ||
    pageLayout.applicationId !== application.id ||
    pageLayout.name !== '13F' ||
    pageLayout.type !== 'STANDALONE_PAGE' ||
    pageLayout.tabs.length !== 1 ||
    pageTab.applicationId !== application.id ||
    pageTab.title !== '13F' ||
    pageTab.widgets.length !== 1 ||
    pageWidget.applicationId !== application.id ||
    pageWidget.title !== '13F' ||
    pageWidget.type !== 'FRONT_COMPONENT' ||
    pageWidget.configuration?.configurationType !== 'FRONT_COMPONENT' ||
    pageWidget.configuration.frontComponentId !== workspaceFrontComponent.id
  ) {
    throw new Error('Corgi 13F runtime page layout is incorrect');
  }

  const companyPageTabs =
    companyRecordPageLayoutsData.companyRecordPageLayouts.flatMap(
      ({ tabs }) => tabs,
    );
  const companyPageTab = exactlyOne(
    companyPageTabs,
    ({ universalIdentifier }) => universalIdentifier === COMPANY_PAGE_TAB_ID,
    'Company 13F page tab',
  );
  const companyPageWidget = exactlyOne(
    companyPageTab.widgets,
    ({ universalIdentifier }) => universalIdentifier === COMPANY_PAGE_WIDGET_ID,
    'Company 13F page widget',
  );
  if (
    companyPageTab.applicationId !== application.id ||
    companyPageTab.title !== '13F' ||
    companyPageTab.widgets.length !== 1 ||
    companyPageWidget.applicationId !== application.id ||
    companyPageWidget.title !== '13F holdings and outreach' ||
    companyPageWidget.type !== 'FRONT_COMPONENT' ||
    companyPageWidget.configuration?.configurationType !== 'FRONT_COMPONENT' ||
    companyPageWidget.configuration.frontComponentId !==
      companyFrontComponent.id
  ) {
    throw new Error('Corgi 13F runtime Company page tab is incorrect');
  }

  const navigation = exactlyOne(
    metadata.navigationMenuItems,
    ({ applicationId }) => applicationId === application.id,
    `13F navigation item sourced from ${NAVIGATION_ID}`,
  );
  if (
    navigation.name !== '13F' ||
    navigation.type !== 'PAGE_LAYOUT' ||
    navigation.pageLayoutId !== pageLayout.id
  ) {
    throw new Error('Corgi 13F runtime navigation is incorrect');
  }

  const role = exactlyOne(
    metadata.getRoles,
    ({ universalIdentifier }) => universalIdentifier === ROLE_ID,
    'Corgi 13F role',
  );
  if (
    application.defaultRoleId !== role.id ||
    role.label !== 'Corgi 13F server role' ||
    role.canReadAllObjectRecords !== false ||
    role.canUpdateAllObjectRecords !== false ||
    role.canSoftDeleteAllObjectRecords !== false ||
    role.canDestroyAllObjectRecords !== false ||
    role.canUpdateAllSettings !== false ||
    role.canAccessAllTools !== false ||
    role.canBeAssignedToUsers !== false ||
    role.canBeAssignedToAgents !== false ||
    role.canBeAssignedToApiKeys !== false ||
    role.objectPermissions.length !== 0 ||
    role.permissionFlags.length !== 0 ||
    role.fieldPermissions.length !== 0
  ) {
    throw new Error('Corgi 13F runtime role is incorrect');
  }

  await verifyIntelligenceContracts();
};

const verify = async () => {
  let lastError;

  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      await verifyOnce();
      console.log('Corgi 13F native workspace is installed and verified');
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 6) {
        await new Promise((resolve) => setTimeout(resolve, 5_000));
      }
    }
  }

  throw lastError;
};

const rollbackFreshInstallation = async () => {
  const initialState = classifyDeploymentState(await readDeploymentState());

  if (
    initialState.mode === 'absent' ||
    initialState.mode === 'registered' ||
    initialState.mode === 'registered-previous' ||
    initialState.mode === 'upgrade-required'
  ) {
    console.log(
      'No Corgi 13F installation remains; exact registration retained for safe retry when present',
    );
    return;
  }

  const result = await graphql({
    operationName: 'RollbackFreshCorgiThirteenFApplication',
    query: `mutation RollbackFreshCorgiThirteenFApplication(
      $applicationId: String!
    ) {
      uninstallApplication(universalIdentifier: $applicationId)
    }`,
    variables: { applicationId: APPLICATION_ID },
  });

  if (result.uninstallApplication !== true) {
    throw new Error('Fresh Corgi 13F application uninstall was not accepted');
  }

  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const state = classifyDeploymentState(await readDeploymentState());

    if (state.mode === 'registered') {
      console.log(
        'Fresh Corgi 13F installation was removed; exact registration retained for safe retry',
      );
      return;
    }
    if (attempt < 6) {
      await new Promise((resolve) => setTimeout(resolve, 5_000));
    }
  }

  throw new Error('Fresh Corgi 13F application remained after uninstall');
};

export { applicationVariableMatches, expectedApplicationVariableDisplayValue };

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const operation = process.argv[2];

  if (operation === 'precheck') {
    await precheck();
  } else if (operation === 'assert-installable') {
    await assertInstallableRegistration();
  } else if (operation === 'configure') {
    await configure();
  } else if (operation === 'verify') {
    await verify();
  } else if (operation === 'rollback') {
    await rollbackFreshInstallation();
  } else {
    throw new Error(
      'Expected precheck, assert-installable, configure, verify, or rollback operation',
    );
  }
}
