import { describe, expect, it } from 'vitest';

import {
  parseFirmTargets,
  parseTargetFirmMatchesPage,
} from 'src/front-components/thirteen-f-workspace/target-mapping-contract';

const mappedAsset = {
  securityId: '33333333-3333-4333-8333-333333333333',
  ticker: 'SHYG',
  issuerName: 'iShares 0-5 Year High Yield Corporate Bond ETF',
  sharesOrPrincipal: '100',
  reportedValue: '250000',
  reportedValueUnit: 'USD',
  portfolioPercent: '2.50000000',
  ownershipPercent: null,
  mappingRelationship: 'PEER_FUND',
  mappingSource: 'CURATED',
  mappingRank: 1,
  mappingConfidence: '0.9500',
  mappingWeightPercent: null,
  mappingRationale: 'Reviewed high-yield peer',
} as const;

const targetSummary = (targetTicker: string) => ({
  targetTicker,
  mappingSetVersion: '2026-12-03.1',
  mappingMode: 'NORMALIZED_DICTIONARY',
  asOfDate: '2026-06-30',
  dateBasis: 'SEC_REPORT_PERIOD',
  coverage: 'COMPLETE',
  comparableAssets: [mappedAsset],
  distinctComparableAssets: 1,
  comparableExposurePercent: '2.50000000',
  positionCount: 7,
  totalReportedValue: '10000000',
});

describe('13F target mapping response contracts', () => {
  it.each(['CHYG', 'GPTZ'])('accepts provenance for %s', (targetTicker) => {
    const summary = targetSummary(targetTicker);
    const page = {
      items: [
        {
          ...summary,
          firmId: '11111111-1111-4111-8111-111111111111',
          legalName: 'Alpha Capital',
          cik: '0001234567',
          crmCompanyId: '22222222-2222-4222-8222-222222222222',
        },
      ],
      pageInfo: { hasNextPage: false, endCursor: null },
      totalCount: 1,
    };

    expect(parseTargetFirmMatchesPage(page)).toEqual(page);
    expect(parseFirmTargets([summary])).toEqual([summary]);
  });

  it.each([
    ['relationship', { mappingRelationship: 'SIMILAR' }],
    ['source', { mappingSource: 'UNKNOWN' }],
    ['rank', { mappingRank: 1.5 }],
    ['confidence', { mappingConfidence: 0.95 }],
    ['weight', { mappingWeightPercent: 25 }],
    ['rationale', { mappingRationale: 42 }],
  ])('rejects an invalid mapping %s', (_label, patch) => {
    const malformed = {
      ...targetSummary('CHYG'),
      comparableAssets: [{ ...mappedAsset, ...patch }],
    };

    expect(() => parseFirmTargets([malformed])).toThrow(
      'target_mapping_response_malformed',
    );
  });

  it.each([
    ['missing set version', { mappingSetVersion: undefined }],
    ['invalid mode', { mappingMode: 'IMPLICIT' }],
  ])('rejects summary provenance with %s', (_label, patch) => {
    expect(() =>
      parseFirmTargets([{ ...targetSummary('CHYG'), ...patch }]),
    ).toThrow('target_mapping_response_malformed');
  });
});
