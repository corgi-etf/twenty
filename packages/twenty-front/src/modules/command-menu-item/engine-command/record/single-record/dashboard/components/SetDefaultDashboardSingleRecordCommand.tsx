import { useLingui } from '@lingui/react/macro';
import { isDefined } from 'twenty-shared/utils';

import { HeadlessEngineCommandWrapperEffect } from '@/command-menu-item/engine-command/components/HeadlessEngineCommandWrapperEffect';
import { useHeadlessCommandContextApi } from '@/command-menu-item/engine-command/hooks/useHeadlessCommandContextApi';
import { useSetDefaultDashboard } from '@/dashboards/hooks/useSetDefaultDashboard';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';

export const SetDefaultDashboardSingleRecordCommand = () => {
  const { selectedRecords } = useHeadlessCommandContextApi();
  const { setDefaultDashboard } = useSetDefaultDashboard();
  const { enqueueSuccessSnackBar } = useSnackBar();
  const { t } = useLingui();
  const recordId = selectedRecords[0]?.id;

  if (!isDefined(recordId)) {
    throw new Error('Record ID is required to set the default dashboard');
  }

  const handleExecute = async () => {
    const dashboard = await setDefaultDashboard(recordId);

    if (isDefined(dashboard)) {
      enqueueSuccessSnackBar({ message: t`Default dashboard updated` });
    }
  };

  return <HeadlessEngineCommandWrapperEffect execute={handleExecute} />;
};
