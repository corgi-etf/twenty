import { callThirteenFRoute } from 'src/front-components/thirteen-f-workspace/client';
import { callCompanyOutreachSummaries } from 'src/front-components/thirteen-f-workspace/company-outreach-client';
import { parseTargetFirmMatchesPage } from 'src/front-components/thirteen-f-workspace/target-mapping-contract';
import type {
  CompanyOutreachSummary,
  PageEnvelope,
  TargetFirmMatch,
  TargetIntelligence,
} from 'src/front-components/thirteen-f-workspace/types';

const TARGET_TICKER_PATTERN = /^[A-Z0-9][A-Z0-9.-]{0,19}$/;
const PAGE_SIZE = 100;
const MAX_PAGES = 100;
const COMPANY_BATCH_SIZE = 100;

type Dependencies = {
  queryTargetHolders(input: {
    targetTicker: string;
    cursor?: string;
    limit: number;
  }): Promise<PageEnvelope<TargetFirmMatch>>;
  queryCompanySummaries(
    companyIds: string[],
  ): Promise<CompanyOutreachSummary[]>;
};

const defaultDependencies: Dependencies = {
  queryTargetHolders: ({ targetTicker, cursor, limit }) =>
    callThirteenFRoute<unknown>({
      action: 'targetHolders',
      targetTicker,
      ...(cursor ? { cursor } : {}),
      limit,
    }).then(parseTargetFirmMatchesPage),
  queryCompanySummaries: callCompanyOutreachSummaries,
};

export const targetTickerFrom = (query: string): string | null => {
  const ticker = query.trim().toUpperCase();
  return TARGET_TICKER_PATTERN.test(ticker) ? ticker : null;
};

export const loadTargetIntelligence = async (
  targetTicker: string,
  dependencies: Dependencies = defaultDependencies,
): Promise<TargetIntelligence> => {
  const matches: TargetFirmMatch[] = [];
  const seenFirmIds = new Set<string>();
  const seenCursors = new Set<string>();
  let cursor: string | undefined;
  let totalCount: number | null = null;
  for (let pageNumber = 0; pageNumber < MAX_PAGES; pageNumber += 1) {
    const page = parseTargetFirmMatchesPage(
      await dependencies.queryTargetHolders({
        targetTicker,
        ...(cursor ? { cursor } : {}),
        limit: PAGE_SIZE,
      }),
    );
    if (
      !Number.isSafeInteger(page.totalCount) ||
      page.totalCount < 0 ||
      (totalCount !== null && page.totalCount !== totalCount)
    ) {
      throw new Error('Target holder pagination changed total count');
    }
    totalCount = page.totalCount;
    for (const match of page.items) {
      if (seenFirmIds.has(match.firmId)) {
        throw new Error('Target holder pagination returned a duplicate firm');
      }
      seenFirmIds.add(match.firmId);
      matches.push(match);
    }
    if (!page.pageInfo.hasNextPage) {
      cursor = undefined;
      break;
    }
    const nextCursor = page.pageInfo.endCursor;
    if (!nextCursor) {
      throw new Error('Target holder pagination omitted its next cursor');
    }
    if (seenCursors.has(nextCursor)) {
      throw new Error('Target holder pagination has a repeated cursor');
    }
    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }
  if (cursor) {
    throw new Error(`Target holder pagination exceeded ${MAX_PAGES} pages`);
  }
  if (matches.length !== (totalCount ?? 0)) {
    throw new Error('Target holder pagination returned an incomplete result');
  }

  const linkedCompanyIds = [
    ...new Set(
      matches.flatMap((match) =>
        match.crmCompanyId ? [match.crmCompanyId] : [],
      ),
    ),
  ];
  const outreachByCompanyId = new Map<string, CompanyOutreachSummary>();
  for (
    let offset = 0;
    offset < linkedCompanyIds.length;
    offset += COMPANY_BATCH_SIZE
  ) {
    const batch = linkedCompanyIds.slice(offset, offset + COMPANY_BATCH_SIZE);
    try {
      const summaries = await dependencies.queryCompanySummaries(batch);
      if (summaries.some((summary) => !batch.includes(summary.companyId))) {
        throw new Error('Company summary returned an unrequested company');
      }
      for (const summary of summaries) {
        outreachByCompanyId.set(summary.companyId, summary);
      }
    } catch {
      // Outreach enriches canonical holder data. A missing or temporarily
      // unavailable CRM app must not hide 13F matches.
    }
  }

  const outreachProfiledCompanyCount = linkedCompanyIds.filter((companyId) =>
    outreachByCompanyId.has(companyId),
  ).length;
  const peerMatches = matches.filter((match) =>
    match.comparableAssets.some(
      (asset) => asset.mappingRelationship === 'PEER_FUND',
    ),
  );
  const peerLinkedMatches = peerMatches.filter(
    (match): match is TargetFirmMatch & { crmCompanyId: string } =>
      typeof match.crmCompanyId === 'string',
  );
  const peerFundOutreachProfiledFirmCount = peerLinkedMatches.filter((match) =>
    outreachByCompanyId.has(match.crmCompanyId),
  ).length;

  return {
    targetTicker,
    peerFundFirmCount: peerMatches.length,
    peerFundLinkedFirmCount: peerLinkedMatches.length,
    peerFundContactedFirmCount: peerLinkedMatches.filter(
      (match) => outreachByCompanyId.get(match.crmCompanyId)?.contacted,
    ).length,
    peerFundOutreachProfiledFirmCount,
    peerFundOutreachUnavailableFirmCount:
      peerLinkedMatches.length - peerFundOutreachProfiledFirmCount,
    peerFundUnmappedFirmCount: peerMatches.filter(
      (match) => !match.crmCompanyId,
    ).length,
    totalCount: totalCount ?? 0,
    linkedCompanyCount: linkedCompanyIds.length,
    contactedLinkedCount: linkedCompanyIds.filter(
      (companyId) => outreachByCompanyId.get(companyId)?.contacted,
    ).length,
    outreachProfiledCompanyCount,
    outreachUnavailableCompanyCount:
      linkedCompanyIds.length - outreachProfiledCompanyCount,
    unmappedFirmCount: matches.filter((match) => !match.crmCompanyId).length,
    matches: matches.map((match) => ({
      match,
      outreach: match.crmCompanyId
        ? (outreachByCompanyId.get(match.crmCompanyId) ?? null)
        : null,
    })),
  };
};
