import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';
import {
  type LogicFunctionExecutionContext,
  Response,
} from 'twenty-sdk/logic-function';

import { COMPANY_OUTREACH_SUMMARY_UNIVERSAL_IDENTIFIER } from 'src/constants';
import { RawCoreGraphqlTransport } from 'src/modules/core/graphql/raw-core-graphql.transport';
import { CoreCompanyOutreachSummaryRepository } from 'src/modules/outreach/graphql/core-company-outreach-summary.repository';
import { buildCompanyOutreachSummaries } from 'src/modules/outreach/services/company-outreach-summary.service';
import { CoreWholesalerRepository } from 'src/modules/wholesaler/onboarding/graphql/core-wholesaler.repository';
import { CoreApiClient } from 'twenty-client-sdk/core';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_COMPANY_IDS = 100;

const readCompanyIds = (payload: unknown): string[] | null => {
  const candidate = (payload as { body?: unknown } | undefined)?.body ?? payload;
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    Array.isArray(candidate) ||
    Object.keys(candidate).some((key) => key !== 'companyIds')
  ) {
    return null;
  }
  const companyIds = (candidate as { companyIds?: unknown }).companyIds;
  if (
    !Array.isArray(companyIds) ||
    companyIds.length < 1 ||
    companyIds.length > MAX_COMPANY_IDS ||
    !companyIds.every(
      (companyId): companyId is string =>
        typeof companyId === 'string' && UUID_PATTERN.test(companyId),
    ) ||
    new Set(companyIds).size !== companyIds.length
  ) {
    return null;
  }
  return companyIds;
};

export const handleCompanyOutreachSummary = async (
  payload: unknown,
  context: LogicFunctionExecutionContext | undefined,
  dependencies: {
    expectedWorkspaceId: string | undefined;
    summarize(companyIds: string[]): Promise<unknown[]>;
  },
) => {
  const companyIds = readCompanyIds(payload);
  if (
    !UUID_PATTERN.test(dependencies.expectedWorkspaceId ?? '') ||
    context?.workspaceId !== dependencies.expectedWorkspaceId ||
    !UUID_PATTERN.test(context?.workspaceMemberId ?? '') ||
    !companyIds
  ) {
    return new Response({ status: 'denied' }, { status: 403 });
  }
  try {
    return new Response(
      { items: await dependencies.summarize(companyIds) },
      { status: 200 },
    );
  } catch {
    return new Response(
      { status: 'temporarily_unavailable' },
      { status: 503 },
    );
  }
};

export const handler = async (
  payload: RoutePayload,
  context?: LogicFunctionExecutionContext,
) => {
  const rawTransport = new RawCoreGraphqlTransport();
  return handleCompanyOutreachSummary(payload, context, {
    expectedWorkspaceId: process.env.CORGI_CRM_WORKSPACE_ID?.trim(),
    summarize: (companyIds) =>
      buildCompanyOutreachSummaries({
        companyIds,
        companyReader: new CoreCompanyOutreachSummaryRepository(rawTransport),
        roleReader: new CoreWholesalerRepository(
          new CoreApiClient(),
          rawTransport,
        ),
      }),
  });
};

export default defineLogicFunction({
  universalIdentifier: COMPANY_OUTREACH_SUMMARY_UNIVERSAL_IDENTIFIER,
  name: 'company-outreach-summary',
  description:
    'Returns non-PII company profile and outreach aggregates for 13F targeting.',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/outreach/company-summaries',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
