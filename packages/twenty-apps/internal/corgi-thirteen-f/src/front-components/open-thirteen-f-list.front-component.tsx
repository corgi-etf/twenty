import { useEffect } from 'react';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { defineFrontComponent } from 'twenty-sdk/define';
import {
  AppPath,
  enqueueSnackbar,
  navigate,
  unmountFrontComponent,
} from 'twenty-sdk/front-component';

import {
  OPEN_THIRTEEN_F_LIST_FRONT_COMPONENT_ID,
  THIRTEEN_F_PAGE_LAYOUT_ID,
} from 'src/constants/universal-identifiers';

type InstalledPageLayout = { id: string; universalIdentifier: string };
type ListStandaloneLayouts = () => Promise<InstalledPageLayout[]>;

const listStandaloneLayouts: ListStandaloneLayouts = async () => {
  const result = await new MetadataApiClient().query({
    getPageLayouts: {
      __args: { pageLayoutType: 'STANDALONE_PAGE' },
      id: true,
      universalIdentifier: true,
    },
  });
  return result.getPageLayouts;
};

export const resolveInstalledThirteenFPageLayoutId = async (
  listLayouts: ListStandaloneLayouts = listStandaloneLayouts,
) =>
  (await listLayouts()).find(
    (layout) => layout.universalIdentifier === THIRTEEN_F_PAGE_LAYOUT_ID,
  )?.id ?? null;

export const OpenThirteenFList = () => {
  useEffect(() => {
    let active = true;
    void resolveInstalledThirteenFPageLayoutId()
      .then(async (installedPageLayoutId) => {
        if (!active) return;
        if (!installedPageLayoutId) throw new Error('layout_not_installed');
        await navigate(AppPath.PageLayoutPage, {
          pageLayoutId: installedPageLayoutId,
        });
      })
      .catch(async () => {
        if (!active) return;
        await enqueueSnackbar({
          message: 'Could not open the 13F list.',
          variant: 'error',
        });
      })
      .finally(() => {
        if (active) void unmountFrontComponent();
      });
    return () => {
      active = false;
    };
  }, []);

  return <div role="status">Opening 13F…</div>;
};

export default defineFrontComponent({
  universalIdentifier: OPEN_THIRTEEN_F_LIST_FRONT_COMPONENT_ID,
  name: 'Open 13F list',
  description:
    'Resolves the installed 13F standalone page and opens it from company context.',
  component: OpenThirteenFList,
});
