import {
  expect,
  test,
  type APIResponse,
  type Locator,
  type Page,
} from '@playwright/test';

const APPROVED_ORIGIN = 'https://crm.corgiinvest.com';
const APPROVED_WORKSPACE_ID = 'eabf5d9d-fc99-4acb-b160-710ecb1db996';
const APPROVED_WORKSPACE_NAME = 'Corgi ETF';
const PAGE_LAYOUT_UNIVERSAL_IDENTIFIER = '6404c75f-c713-4db1-965d-6cf54178a18f';
const COMPANY_PAGE_TAB_UNIVERSAL_IDENTIFIER =
  '5df819c3-7851-4a51-86ab-29c5c9ed0830';
const TARGET_TICKER = 'CHYG';
const FRONT_COMPONENT_ERROR_PREFIX = 'FrontComponent error:';
const ERROR_PROBE_KEY = '__corgiThirteenFFrontComponentErrorSeen';
const UUID_PATH_FRAGMENT =
  '[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const UUID_PATTERN = new RegExp(`^${UUID_PATH_FRAGMENT}$`, 'i');

type MetadataSnapshot = {
  currentWorkspace?: { id?: string; displayName?: string };
  currentUser?: {
    currentWorkspace?: { id?: string; displayName?: string };
    currentUserWorkspace?: {
      id?: string;
      isImpersonating?: boolean;
    };
  };
  getPageLayouts?: Array<{
    id?: string;
    universalIdentifier?: string;
    name?: string;
    type?: string;
  }>;
  companyRecordPageLayouts?: Array<{
    id?: string;
    tabs?: Array<{
      id?: string;
      universalIdentifier?: string;
      title?: string;
    }>;
  }>;
};

const requiredEnvironment = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
};

const readJson = async <T>(
  response: APIResponse,
  label: string,
): Promise<T> => {
  if (!response.ok()) {
    throw new Error(`${label} failed with HTTP ${response.status()}`);
  }
  return (await response.json()) as T;
};

const clickNativeFrontComponentButton = async (
  page: Page,
  button: Locator,
): Promise<void> => {
  await expect(button).toBeVisible();

  const nativeState = await button.evaluate((element) => ({
    disabled:
      element instanceof HTMLButtonElement ? element.disabled : undefined,
    tagName: element.tagName,
  }));

  expect(nativeState).toEqual({ disabled: false, tagName: 'BUTTON' });

  // Twenty's non-editable sortable widget wrapper exposes aria-disabled=true.
  // Playwright inherits that ARIA state and rejects locator.click(), even though
  // the native button remains pointer-interactive for an end user.
  await button.evaluate((element) =>
    element.scrollIntoView({ block: 'center', inline: 'center' }),
  );
  const box = await button.boundingBox();

  expect(box).not.toBeNull();
  if (!box) throw new Error('FrontComponent button has no rendered bounds');

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};

const fillNativeFrontComponentInput = async (
  page: Page,
  input: Locator,
  value: string,
): Promise<void> => {
  await expect(input).toBeVisible();
  const nativeState = await input.evaluate((element) => ({
    disabled:
      element instanceof HTMLInputElement ? element.disabled : undefined,
    ownAriaDisabled: element.getAttribute('aria-disabled'),
    pointerEvents: globalThis.getComputedStyle(element).pointerEvents,
    tagName: element.tagName,
  }));

  expect(nativeState).toEqual({
    disabled: false,
    ownAriaDisabled: null,
    pointerEvents: 'auto',
    tagName: 'INPUT',
  });

  await input.evaluate((element) =>
    element.scrollIntoView({ block: 'center', inline: 'center' }),
  );
  const box = await input.boundingBox();
  expect(box).not.toBeNull();
  if (!box) throw new Error('FrontComponent input has no rendered bounds');

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.press(
    process.platform === 'darwin' ? 'Meta+A' : 'Control+A',
  );
  if (value) await page.keyboard.type(value);
  await expect.poll(() => input.inputValue()).toBe(value);
};

const readButtonLabel = async (button: Locator): Promise<string> => {
  const label = (await button.textContent())?.trim();

  expect(label).toBeTruthy();
  if (!label) throw new Error('FrontComponent button has no accessible label');

  return label;
};

const selectPageLayoutTab = async (
  page: Page,
  tabId: string,
  title: string,
): Promise<void> => {
  const tabButton = page.getByTestId(`tab-${tabId}`);
  const moreButton = page.getByTestId('tab-tab-more-button');

  await expect
    .poll(
      async () =>
        (await tabButton.isVisible()) || (await moreButton.isVisible()),
      { timeout: 30_000 },
    )
    .toBe(true);

  if (await tabButton.isVisible()) {
    await tabButton.click();
  } else {
    await moreButton.click();
    await page.getByRole('option', { name: title, exact: true }).click();
  }

  await expect(page).toHaveURL(new RegExp(`#${tabId}$`));
};

const resolvePageLayout = async (page: Page, origin: string) => {
  const response = await page.request.post(new URL('/metadata', origin).href, {
    headers: { Origin: origin },
    data: {
      operationName: 'VerifyCorgiThirteenFRenderedPage',
      query: `query VerifyCorgiThirteenFRenderedPage {
        currentWorkspace { id displayName }
        currentUser {
          currentWorkspace { id displayName }
          currentUserWorkspace { id isImpersonating }
        }
        getPageLayouts(pageLayoutType: STANDALONE_PAGE) {
          id
          universalIdentifier
          name
          type
        }
        companyRecordPageLayouts: getPageLayouts(pageLayoutType: RECORD_PAGE) {
          id
          tabs {
            id
            universalIdentifier
            title
          }
        }
      }`,
    },
  });
  const body = await readJson<{
    data?: MetadataSnapshot;
    errors?: unknown[];
  }>(response, 'Corgi 13F rendered-page metadata');

  expect(body.errors).toBeUndefined();
  expect(body.data?.currentWorkspace).toEqual({
    id: APPROVED_WORKSPACE_ID,
    displayName: APPROVED_WORKSPACE_NAME,
  });
  expect(body.data?.currentUser?.currentWorkspace).toEqual({
    id: APPROVED_WORKSPACE_ID,
    displayName: APPROVED_WORKSPACE_NAME,
  });
  expect(body.data?.currentUser?.currentUserWorkspace).toMatchObject({
    id: requiredEnvironment('CORGI_CRM_EXPECTED_USER_WORKSPACE_ID'),
    isImpersonating: false,
  });

  const matches = (body.data?.getPageLayouts ?? []).filter(
    ({ universalIdentifier }) =>
      universalIdentifier === PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  );
  expect(matches).toHaveLength(1);
  expect(matches[0]).toMatchObject({
    universalIdentifier: PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
    name: '13F',
    type: 'STANDALONE_PAGE',
  });
  expect(matches[0].id).toMatch(UUID_PATTERN);

  const companyPageTabs = (body.data?.companyRecordPageLayouts ?? []).flatMap(
    ({ tabs }) => tabs ?? [],
  );
  const companyPageTabMatches = companyPageTabs.filter(
    ({ universalIdentifier }) =>
      universalIdentifier === COMPANY_PAGE_TAB_UNIVERSAL_IDENTIFIER,
  );

  expect(companyPageTabMatches).toHaveLength(1);
  expect(companyPageTabMatches[0]).toMatchObject({
    universalIdentifier: COMPANY_PAGE_TAB_UNIVERSAL_IDENTIFIER,
    title: '13F',
  });
  expect(companyPageTabMatches[0].id).toMatch(UUID_PATTERN);

  return {
    companyPageTab: companyPageTabMatches[0],
    pageLayout: matches[0],
  };
};

test.describe.configure({ retries: 0 });

test.skip(
  process.env.CORGI_THIRTEEN_F_FRONT_COMPONENT_SMOKE?.trim() !== 'true',
  'Corgi 13F rendered-page verification is workflow-only.',
);

test('renders and navigates the native 13F page without a FrontComponent runtime error', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const origin = new URL(requiredEnvironment('FRONTEND_BASE_URL')).origin;
  expect(origin).toBe(APPROVED_ORIGIN);
  expect(requiredEnvironment('CORGI_CRM_EXPECTED_WORKSPACE_ID')).toBe(
    APPROVED_WORKSPACE_ID,
  );

  const { companyPageTab, pageLayout } = await resolvePageLayout(page, origin);

  await page.addInitScript(
    ({ errorPrefix, probeKey }) => {
      const runtimeWindow = window as unknown as Record<string, unknown>;
      runtimeWindow[probeKey] = false;

      const recordFrontComponentError = () => {
        if (document.body?.textContent?.includes(errorPrefix)) {
          runtimeWindow[probeKey] = true;
        }
      };
      const observeDocument = () => {
        recordFrontComponentError();
        new MutationObserver(recordFrontComponentError).observe(
          document.documentElement,
          {
            characterData: true,
            childList: true,
            subtree: true,
          },
        );
      };

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', observeDocument, {
          once: true,
        });
      } else {
        observeDocument();
      }
    },
    {
      errorPrefix: FRONT_COMPONENT_ERROR_PREFIX,
      probeKey: ERROR_PROBE_KEY,
    },
  );

  await page.goto(new URL(`/page/${pageLayout.id}`, origin).href, {
    waitUntil: 'domcontentloaded',
  });

  await expect(
    page.getByRole('heading', { name: '13F', exact: true }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('input[aria-label="Search 13F data"]')).toBeVisible(
    { timeout: 30_000 },
  );
  await expect(page.getByRole('region', { name: '13F firms' })).toBeVisible({
    timeout: 30_000,
  });

  const searchInput = page.locator('input[aria-label="Search 13F data"]');
  await fillNativeFrontComponentInput(page, searchInput, 'ITA');
  await expect(
    page.getByRole('heading', { name: /^Securities \(\d+\)$/ }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(
    page.getByRole('button', { name: /\bITA\b/ }).first(),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);

  await fillNativeFrontComponentInput(page, searchInput, '');
  await expect(page.getByRole('region', { name: '13F firms' })).toBeVisible({
    timeout: 30_000,
  });

  const firmDirectory = page.getByRole('region', { name: '13F firms' });
  const directoryFirmButton = firmDirectory.getByRole('button').first();
  const directoryFirmName = await readButtonLabel(directoryFirmButton);

  await clickNativeFrontComponentButton(page, directoryFirmButton);

  const firmHoldings = page.getByRole('table', { name: 'Firm holdings' });
  await expect(firmHoldings).toBeVisible({ timeout: 30_000 });
  await expect(
    page.getByRole('heading', {
      name: directoryFirmName,
      exact: true,
    }),
  ).toBeVisible();

  const tickerButton = firmHoldings.getByRole('button').first();
  const ticker = await readButtonLabel(tickerButton);

  await clickNativeFrontComponentButton(page, tickerButton);

  const securityHoldingFirms = page.getByRole('table', {
    name: 'Security holding firms',
  });
  await expect(securityHoldingFirms).toBeVisible({ timeout: 30_000 });
  await expect(
    page.getByRole('heading', {
      name: `Firms holding ${ticker}`,
      exact: true,
    }),
  ).toBeVisible();

  const holderFirmButton = securityHoldingFirms.getByRole('button').first();
  const holderFirmName = await readButtonLabel(holderFirmButton);

  await clickNativeFrontComponentButton(page, holderFirmButton);

  await expect(page.getByRole('table', { name: 'Firm holdings' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(
    page.getByRole('heading', { name: holderFirmName, exact: true }),
  ).toBeVisible();

  await page.goto(new URL(`/page/${pageLayout.id}`, origin).href, {
    waitUntil: 'domcontentloaded',
  });
  const targetSearchInput = page.locator('input[aria-label="Search 13F data"]');
  await expect(targetSearchInput).toBeVisible({ timeout: 30_000 });
  await fillNativeFrontComponentInput(page, targetSearchInput, TARGET_TICKER);

  const targetHolders = page.getByRole('region', {
    name: `${TARGET_TICKER} target holders`,
  });
  await expect(targetHolders).toBeVisible({ timeout: 60_000 });
  await expect(
    targetHolders.getByRole('heading', {
      name: `${TARGET_TICKER} mapped-asset holders`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    targetHolders.getByText('Peer-fund firms contacted', { exact: true }),
  ).toBeVisible();
  await expect(
    targetHolders.getByText(
      /contacted among peer-fund firms with available outreach profiles/,
    ),
  ).toBeVisible();
  await expect(
    targetHolders.getByText(/peer-fund known lower bound/),
  ).toBeVisible();
  await expect(
    targetHolders.getByText('All mapped-asset firms contacted', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    targetHolders.getByText(/all mapped-asset known lower bound/),
  ).toBeVisible();
  await expect(
    targetHolders.getByText(/^\d+(?:\.\d+)?%$/, { exact: true }).first(),
  ).toBeVisible();
  for (const summary of [
    'Mapped exposure (not a similarity score)',
    'Portfolio scale',
    'CRM firm size',
  ]) {
    await expect(
      targetHolders.getByText(summary, { exact: true }),
    ).toBeVisible();
  }
  await expect(
    targetHolders.getByRole('heading', {
      name: 'Full result-set summary',
      exact: true,
    }),
  ).toBeVisible();
  const filterToolbar = targetHolders.getByRole('region', {
    name: 'Filter and sort matching firms',
  });
  await expect(filterToolbar).toBeVisible();
  for (const label of [
    'Outreach status',
    'CRM mapping',
    'Mapped asset or fund ticker',
    'Relationship type',
    'Contact method',
    'Minimum peer exposure percent',
    'Maximum peer exposure percent',
    'Minimum mapped exposure percent',
    'Maximum mapped exposure percent',
    'Minimum portfolio value',
    'Maximum portfolio value',
    'Minimum AUM',
    'Maximum AUM',
    'Minimum positions',
    'Maximum positions',
    'Minimum total contacts',
    'Maximum total contacts',
    'Last contacted from',
    'Last contacted to',
  ]) {
    await expect(
      filterToolbar.getByLabel(label, { exact: true }),
    ).toBeVisible();
  }
  await expect(
    filterToolbar.getByLabel('Sort matching firms by', { exact: true }),
  ).toHaveValue('peer_exposure');
  await expect(
    filterToolbar.getByRole('button', {
      name: 'Sort direction: descending',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    filterToolbar.getByText(/^Showing \d+ of \d+ firms$/),
  ).toBeVisible();

  const matchingFirms = targetHolders.getByRole('table', {
    name: `${TARGET_TICKER} matching firms`,
  });
  await expect(matchingFirms).toBeVisible();
  await expect
    .poll(() => matchingFirms.locator('tbody tr').count())
    .toBeGreaterThan(0);
  for (const column of [
    'Firm',
    'Mapped assets',
    'Peer exposure',
    'Mapped exposure',
    'Portfolio',
    'Company size',
    'Contact history',
  ]) {
    await expect(
      matchingFirms.getByRole('columnheader', { name: column, exact: true }),
    ).toBeVisible();
  }
  await expect(
    matchingFirms
      .getByText(/^(?:Peer fund|Reference asset|Portfolio constituent|Self)$/)
      .first(),
  ).toBeVisible();
  await expect(
    matchingFirms.getByText(/^Dictionary \S+/).first(),
  ).toBeVisible();
  await expect(
    matchingFirms
      .getByText(
        /^Exposure .+ · .+ · Confidence (?:\d+(?:\.\d+)?%|unavailable) · Rank (?:\d+|unavailable)/,
      )
      .first(),
  ).toBeVisible();

  const linkedCompanyButton = matchingFirms.locator('tbody button').first();
  await expect(linkedCompanyButton).toBeVisible();
  await clickNativeFrontComponentButton(page, linkedCompanyButton);
  await expect(page).toHaveURL(
    new RegExp(`/object/company/${UUID_PATH_FRAGMENT}(?:\\?[^#]*)?$`, 'i'),
  );

  await selectPageLayoutTab(page, companyPageTab.id!, '13F');
  const companyIntelligence = page.getByRole('region', {
    name: 'Company 13F intelligence',
  });
  await expect(companyIntelligence).toBeVisible({ timeout: 60_000 });
  await expect(
    companyIntelligence.getByText('Company size', { exact: true }),
  ).toBeVisible();
  await expect(
    companyIntelligence.getByText('Contact history', { exact: true }),
  ).toBeVisible();
  await expect(
    companyIntelligence.getByText(
      /^Internal \d+ · External \d+ · Unassigned \d+$/,
    ),
  ).toBeVisible();
  await expect(
    companyIntelligence.getByText(
      /^(?:Email|Phone|LinkedIn|Meeting|Other) \d+(?: · (?:Email|Phone|LinkedIn|Meeting|Other) \d+)*$|^No methods logged$/,
    ),
  ).toBeVisible();
  const relevantFunds = companyIntelligence.getByRole('table', {
    name: 'Relevant Corgi target funds',
  });
  await expect(relevantFunds).toBeVisible();
  for (const label of [
    'Filter by Corgi fund ticker',
    'Filter by relationship type',
    'Sort relevant funds by',
  ]) {
    await expect(
      companyIntelligence.getByLabel(label, { exact: true }),
    ).toBeVisible();
  }
  await expect(
    companyIntelligence.getByRole('button', {
      name: 'Relevant fund sort direction: descending',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    relevantFunds.getByRole('columnheader', {
      name: 'Peer exposure',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    relevantFunds.getByText(TARGET_TICKER, { exact: true }),
  ).toBeVisible();
  await expect(
    relevantFunds
      .getByText(/^(?:Peer fund|Reference asset|Portfolio constituent|Self)$/)
      .first(),
  ).toBeVisible();
  await expect(
    relevantFunds.getByText(/^Dictionary \S+/).first(),
  ).toBeVisible();
  await expect(page.getByRole('table', { name: 'Firm holdings' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText(FRONT_COMPONENT_ERROR_PREFIX)).toHaveCount(0);
  expect(
    await page.evaluate(
      (probeKey) =>
        Boolean((window as unknown as Record<string, unknown>)[probeKey]),
      ERROR_PROBE_KEY,
    ),
  ).toBe(false);
});
