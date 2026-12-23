import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import {
  initWithWritePermissions,
  readWriteAuthorizationStatuses,
} from '../../../../services/health/appleHealthAdapter';
import { useAppleHealthConnectionStore } from '../../../../store/appleHealthConnectionStore';
import { useAppleHealthWriteAccessStore } from '../../../../store/appleHealthWriteAccessStore';
import { useAppleHealthPermissionsLifecycle } from '../useAppleHealthPermissionsLifecycle';

jest.mock('../../../../services/health/appleHealthAdapter', () => ({
  initWithWritePermissions: jest.fn(),
  readWriteAuthorizationStatuses: jest.fn(),
  subscribeToAuthorizationRequests: jest.fn(),
}));

jest.mock('../../../../store/appleHealthConnectionStore', () => ({
  useAppleHealthConnectionStore: jest.fn(),
}));

const mockInit = initWithWritePermissions as jest.Mock;
const mockReadStatuses = readWriteAuthorizationStatuses as jest.Mock;
const DENIED_HR = { HKQuantityTypeIdentifierHeartRate: 1 };
const GRANTED_HR = { HKQuantityTypeIdentifierHeartRate: 2 };

let appStateListener: ((state: AppStateStatus) => void) | null = null;
const removeListener = jest.fn();
const mockUseStore = useAppleHealthConnectionStore as unknown as jest.Mock;

type StoreState = { hydrated: boolean; connected: boolean };

function mockStore(state: StoreState) {
  mockUseStore.mockImplementation((selector: (s: StoreState) => unknown) => selector(state));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockInit.mockResolvedValue(undefined);
  mockReadStatuses.mockReturnValue(GRANTED_HR);
  useAppleHealthWriteAccessStore.setState({ statuses: null });
  appStateListener = null;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListener = listener as (state: AppStateStatus) => void;
    return { remove: removeListener } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('useAppleHealthPermissionsLifecycle', () => {
  it('re-invokes initWithWritePermissions once when hydrated and connected', async () => {
    mockStore({ hydrated: true, connected: true });

    await renderHook(() => useAppleHealthPermissionsLifecycle());

    await waitFor(() => {
      expect(mockInit).toHaveBeenCalledTimes(1);
    });
  });

  it('does not invoke initWithWritePermissions while the store is still hydrating', async () => {
    mockStore({ hydrated: false, connected: true });

    await renderHook(() => useAppleHealthPermissionsLifecycle());

    expect(mockInit).not.toHaveBeenCalled();
  });

  it('does not invoke initWithWritePermissions when the user is not connected', async () => {
    mockStore({ hydrated: true, connected: false });

    await renderHook(() => useAppleHealthPermissionsLifecycle());

    expect(mockInit).not.toHaveBeenCalled();
  });

  it('only refreshes once per mount even if the hook re-renders', async () => {
    mockStore({ hydrated: true, connected: true });

    const { rerender } = await renderHook(() => useAppleHealthPermissionsLifecycle());

    await waitFor(() => {
      expect(mockInit).toHaveBeenCalledTimes(1);
    });

    await rerender({});
    await rerender({});

    expect(mockInit).toHaveBeenCalledTimes(1);
  });

  it('re-reads the grants after the launch request', async () => {
    mockStore({ hydrated: true, connected: true });

    await renderHook(() => useAppleHealthPermissionsLifecycle());

    await waitFor(() => {
      expect(useAppleHealthWriteAccessStore.getState().statuses).toEqual(GRANTED_HR);
    });
    const lastRead = mockReadStatuses.mock.invocationCallOrder.at(-1) ?? 0;
    expect(lastRead).toBeGreaterThan(mockInit.mock.invocationCallOrder[0] ?? Infinity);
  });

  it('re-reads the grants on every return to the foreground without asking again', async () => {
    mockStore({ hydrated: true, connected: true });
    await renderHook(() => useAppleHealthPermissionsLifecycle());
    await waitFor(() => expect(mockInit).toHaveBeenCalledTimes(1));

    mockReadStatuses.mockReturnValue(DENIED_HR);
    await act(async () => appStateListener?.('background'));
    expect(useAppleHealthWriteAccessStore.getState().statuses).toEqual(GRANTED_HR);

    await act(async () => appStateListener?.('active'));
    expect(useAppleHealthWriteAccessStore.getState().statuses).toEqual(DENIED_HR);
    expect(mockInit).toHaveBeenCalledTimes(1);
  });

  it('does not watch the foreground while Apple Health is not connected', async () => {
    mockStore({ hydrated: true, connected: false });

    await renderHook(() => useAppleHealthPermissionsLifecycle());

    expect(appStateListener).toBeNull();
    expect(mockReadStatuses).not.toHaveBeenCalled();
  });

  it('stops watching the foreground on unmount', async () => {
    mockStore({ hydrated: true, connected: true });
    const { unmount } = await renderHook(() => useAppleHealthPermissionsLifecycle());

    await act(async () => unmount());

    expect(removeListener).toHaveBeenCalled();
  });

  it('swallows initWithWritePermissions failures without throwing', async () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(jest.fn());
    mockInit.mockRejectedValue(new Error('permission refresh denied'));
    mockStore({ hydrated: true, connected: true });

    await renderHook(() => useAppleHealthPermissionsLifecycle());

    await waitFor(() => {
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        '[useAppleHealthPermissionsLifecycle] refresh failed:',
        expect.any(Error),
      );
    });

    consoleErrorSpy.mockRestore();
  });
});
