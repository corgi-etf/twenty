import { useMutation } from '@apollo/client/react';
import { t } from '@lingui/core/macro';

import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import {
  DefaultDashboardDocument,
  SetDefaultDashboardDocument,
} from '~/generated-metadata/graphql';

export const useSetDefaultDashboard = () => {
  const [mutate] = useMutation(SetDefaultDashboardDocument);
  const { enqueueErrorSnackBar } = useSnackBar();

  const setDefaultDashboard = async (dashboardId: string) => {
    try {
      const result = await mutate({
        variables: { id: dashboardId },
        refetchQueries: [DefaultDashboardDocument],
        awaitRefetchQueries: true,
      });

      return result.data?.setDefaultDashboard;
    } catch {
      enqueueErrorSnackBar({ message: t`Failed to set default dashboard` });

      return undefined;
    }
  };

  return { setDefaultDashboard };
};
