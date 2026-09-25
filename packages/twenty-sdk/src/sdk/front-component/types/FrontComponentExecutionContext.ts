import { type AppLocale } from 'twenty-shared/translations';

import { type FrontComponentSelectedObjectMetadata } from './FrontComponentSelectedObjectMetadata';

export type FrontComponentExecutionContext = {
  frontComponentId: string;
  userId: string | null;
  /**
   * @deprecated Use `selectedRecordIds` instead. Derive single record as `selectedRecordIds.length === 1 ? selectedRecordIds[0] : null`.
   */
  recordId: string | null;
  /** All selected record IDs */
  selectedRecordIds: string[];
  selectedObjectMetadata?: FrontComponentSelectedObjectMetadata | null;
  timelineActivityId: string | null;
  /** Resolved color scheme of the host UI ('System' is already resolved) */
  colorScheme: 'light' | 'dark';
  locale?: AppLocale;
};
