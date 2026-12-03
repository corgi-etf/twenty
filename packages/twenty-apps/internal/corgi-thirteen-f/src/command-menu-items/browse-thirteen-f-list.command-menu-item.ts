import {
  defineCommandMenuItem,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  BROWSE_THIRTEEN_F_LIST_COMMAND_ID,
  OPEN_THIRTEEN_F_LIST_FRONT_COMPONENT_ID,
} from 'src/constants/universal-identifiers';

export default defineCommandMenuItem({
  universalIdentifier: BROWSE_THIRTEEN_F_LIST_COMMAND_ID,
  label: 'Browse 13F list',
  shortLabel: 'Browse 13F',
  isPinned: true,
  availabilityType: 'GLOBAL_OBJECT_CONTEXT',
  availabilityObjectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  frontComponentUniversalIdentifier:
    OPEN_THIRTEEN_F_LIST_FRONT_COMPONENT_ID,
});
