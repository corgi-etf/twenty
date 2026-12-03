import { act, renderHook } from '@testing-library/react';

import { useSetDefaultDashboard } from '@/dashboards/hooks/useSetDefaultDashboard';
import {
  DefaultDashboardDocument,
  SetDefaultDashboardDocument,
} from '~/generated-metadata/graphql';

const mutateMock = jest.fn();
const enqueueErrorSnackBarMock = jest.fn();

jest.mock('@apollo/client/react', () => ({
  useMutation: (document: unknown) => {
    expect(document).toBe(SetDefaultDashboardDocument);

    return [mutateMock];
  },
}));

jest.mock('@/ui/feedback/snack-bar-manager/hooks/useSnackBar', () => ({
  useSnackBar: () => ({
    enqueueErrorSnackBar: enqueueErrorSnackBarMock,
  }),
}));

describe('useSetDefaultDashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('updates the selection and refreshes the default dashboard query', async () => {
    const dashboard = {
      id: 'f31ecf3b-87d3-4e8a-a84b-b6f0f3f8c7e2',
      pageLayoutId: '22222222-2222-4222-8222-222222222222',
      title: 'My First Dashboard',
    };

    mutateMock.mockResolvedValue({
      data: { setDefaultDashboard: dashboard },
    });

    const { result } = renderHook(() => useSetDefaultDashboard());
    let returnedDashboard;

    await act(async () => {
      returnedDashboard = await result.current.setDefaultDashboard(
        dashboard.id,
      );
    });

    expect(mutateMock).toHaveBeenCalledWith({
      variables: { id: dashboard.id },
      refetchQueries: [DefaultDashboardDocument],
      awaitRefetchQueries: true,
    });
    expect(returnedDashboard).toEqual(dashboard);
  });

  it('reports mutation failures without changing the selection', async () => {
    mutateMock.mockRejectedValue(new Error('network unavailable'));

    const { result } = renderHook(() => useSetDefaultDashboard());
    let returnedDashboard;

    await act(async () => {
      returnedDashboard = await result.current.setDefaultDashboard(
        'f31ecf3b-87d3-4e8a-a84b-b6f0f3f8c7e2',
      );
    });

    expect(returnedDashboard).toBeUndefined();
    expect(enqueueErrorSnackBarMock).toHaveBeenCalledWith({
      message: 'Failed to set default dashboard',
    });
  });
});
