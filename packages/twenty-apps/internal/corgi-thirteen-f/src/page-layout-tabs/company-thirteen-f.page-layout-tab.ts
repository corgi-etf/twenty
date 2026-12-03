import {
  definePageLayoutTab,
  PageLayoutTabLayoutMode,
  STANDARD_PAGE_LAYOUT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  COMPANY_THIRTEEN_F_FRONT_COMPONENT_ID,
  COMPANY_THIRTEEN_F_PAGE_TAB_ID,
  COMPANY_THIRTEEN_F_PAGE_WIDGET_ID,
} from 'src/constants/universal-identifiers';

export default definePageLayoutTab({
  universalIdentifier: COMPANY_THIRTEEN_F_PAGE_TAB_ID,
  pageLayoutUniversalIdentifier:
    STANDARD_PAGE_LAYOUT_UNIVERSAL_IDENTIFIERS.companyRecordPage
      .universalIdentifier,
  title: '13F',
  position: 1000,
  icon: 'IconChartPie',
  layoutMode: PageLayoutTabLayoutMode.CANVAS,
  widgets: [
    {
      universalIdentifier: COMPANY_THIRTEEN_F_PAGE_WIDGET_ID,
      title: '13F holdings and outreach',
      type: 'FRONT_COMPONENT',
      configuration: {
        configurationType: 'FRONT_COMPONENT',
        frontComponentUniversalIdentifier:
          COMPANY_THIRTEEN_F_FRONT_COMPONENT_ID,
      },
    },
  ],
});
