import { gql } from '@apollo/client';

export const DEFAULT_DASHBOARD = gql`
  query DefaultDashboard {
    defaultDashboard {
      id
      title
      pageLayoutId
    }
  }
`;
