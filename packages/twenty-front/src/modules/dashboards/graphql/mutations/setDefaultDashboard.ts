import { gql } from '@apollo/client';

export const SET_DEFAULT_DASHBOARD = gql`
  mutation SetDefaultDashboard($id: UUID!) {
    setDefaultDashboard(id: $id) {
      id
      title
      pageLayoutId
    }
  }
`;
