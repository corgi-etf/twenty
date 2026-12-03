// @vitest-environment jsdom

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { TargetHolderResults } from 'src/front-components/thirteen-f-workspace/target-holder-results';
import type {
  CompanyOutreachSummary,
  TargetFirmMatch,
  TargetIntelligence,
} from 'src/front-components/thirteen-f-workspace/types';

const outreach = (companyId: string): CompanyOutreachSummary => ({
  companyId,
  profile: {
    name: companyId,
    firmType: 'RIA',
    assetsUnderManagement: '$1B',
    employees: 10,
    totalAccounts: '100',
    investmentAdviserRepresentatives: '5',
  },
  contacted: true,
  lastContactedAt: '2026-11-20T12:00:00.000Z',
  totalCount: 1,
  internalCount: 1,
  externalCount: 0,
  unassignedCount: 0,
  methodCounts: {
    phoneCall: 0,
    email: 1,
    linkedin: 0,
    meeting: 0,
    other: 0,
  },
});

const match = (
  legalName: string,
  peerExposure: string,
  crmCompanyId: string | null,
): TargetFirmMatch => ({
  firmId: `firm-${legalName}`,
  legalName,
  cik: null,
  crmCompanyId,
  targetTicker: 'CHYG',
  mappingSetVersion: '2026-12-03.1',
  mappingMode: 'NORMALIZED_DICTIONARY',
  asOfDate: '2026-06-30',
  dateBasis: 'SEC_REPORT_PERIOD',
  coverage: 'FULL',
  comparableAssets: [
    {
      securityId: `security-${legalName}`,
      ticker: 'SHYG',
      issuerName: 'Peer fund',
      sharesOrPrincipal: null,
      reportedValue: null,
      reportedValueUnit: 'USD',
      portfolioPercent: peerExposure,
      ownershipPercent: null,
      mappingRelationship: 'PEER_FUND',
      mappingSource: 'CURATED',
      mappingRank: 1,
      mappingConfidence: '0.9',
      mappingWeightPercent: null,
      mappingRationale: null,
    },
  ],
  distinctComparableAssets: 1,
  comparableExposurePercent: peerExposure,
  positionCount: 10,
  totalReportedValue: '1000000',
});

const intelligence: TargetIntelligence = {
  targetTicker: 'CHYG',
  peerFundFirmCount: 3,
  peerFundLinkedFirmCount: 2,
  peerFundContactedFirmCount: 2,
  peerFundOutreachProfiledFirmCount: 2,
  peerFundOutreachUnavailableFirmCount: 0,
  peerFundUnmappedFirmCount: 1,
  totalCount: 3,
  linkedCompanyCount: 2,
  contactedLinkedCount: 2,
  outreachProfiledCompanyCount: 2,
  outreachUnavailableCompanyCount: 0,
  unmappedFirmCount: 1,
  matches: [
    {
      match: match('Alpha Advisory', '1', 'company-alpha'),
      outreach: outreach('company-alpha'),
    },
    {
      match: match('Zeta Capital', '9', 'company-zeta'),
      outreach: outreach('company-zeta'),
    },
    { match: match('Middle Unmapped', '5', null), outreach: null },
  ],
};

const containers: HTMLElement[] = [];

afterEach(() => {
  for (const container of containers.splice(0)) container.remove();
});

const selectByLabel = (container: HTMLElement, label: string) => {
  const select = container.querySelector<HTMLSelectElement>(
    `select[aria-label="${label}"]`,
  );
  if (!select) throw new Error(`Missing select: ${label}`);
  return select;
};

const buttonByLabel = (container: HTMLElement, label: string) => {
  const button = container.querySelector<HTMLButtonElement>(
    `button[aria-label="${label}"]`,
  );
  if (!button) throw new Error(`Missing button: ${label}`);
  return button;
};

const visibleFirmNames = (container: HTMLElement) =>
  Array.from(
    container.querySelectorAll<HTMLTableRowElement>(
      'table[aria-label="CHYG matching firms"] tbody tr',
    ),
    (row) => row.querySelector('td')?.textContent ?? '',
  );

describe('target holder result interactions', () => {
  it('changes filters and sorting and restores defaults on reset', async () => {
    const container = document.createElement('div');
    containers.push(container);
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <TargetHolderResults
          intelligence={intelligence}
          onOpenCompany={() => undefined}
        />,
      );
    });
    expect(visibleFirmNames(container)[0]).toContain('Zeta Capital');

    const crmMapping = selectByLabel(container, 'CRM mapping');
    await act(async () => {
      crmMapping.value = 'unmapped';
      crmMapping.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.textContent).toContain('Showing 1 of 3 firms');
    expect(visibleFirmNames(container)).toHaveLength(1);
    expect(visibleFirmNames(container)[0]).toContain('Middle Unmapped');

    await act(async () => {
      buttonByLabel(container, 'Reset filters and sorting').click();
    });
    expect(crmMapping.value).toBe('all');
    expect(selectByLabel(container, 'Sort matching firms by').value).toBe(
      'peer_exposure',
    );
    expect(visibleFirmNames(container)[0]).toContain('Zeta Capital');

    const sortSelect = selectByLabel(container, 'Sort matching firms by');
    await act(async () => {
      sortSelect.value = 'firm_name';
      sortSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(visibleFirmNames(container)[0]).toContain('Zeta Capital');
    await act(async () => {
      buttonByLabel(container, 'Sort direction: descending').click();
    });
    expect(visibleFirmNames(container)[0]).toContain('Alpha Advisory');

    await act(async () => {
      buttonByLabel(container, 'Reset filters and sorting').click();
    });
    expect(sortSelect.value).toBe('peer_exposure');
    expect(buttonByLabel(container, 'Sort direction: descending')).toBeTruthy();
    expect(visibleFirmNames(container)[0]).toContain('Zeta Capital');

    await act(async () => root.unmount());
  });
});
