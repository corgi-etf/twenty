import { useQuery } from '@apollo/client/react';

import { DefaultDashboardDocument } from '~/generated-metadata/graphql';

export const useDefaultDashboard = ({
  skip = false,
}: { skip?: boolean } = {}) => {
  const { data, loading } = useQuery(DefaultDashboardDocument, { skip });

  return {
    defaultDashboard: data?.defaultDashboard ?? null,
    isLoading: loading,
  };
};
