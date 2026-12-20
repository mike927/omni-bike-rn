import { renderHook, act } from '@testing-library/react-native';

import {
  initWithWritePermissions,
  readWriteAuthorizationStatuses,
} from '../../../../services/health/appleHealthAdapter';
import { useEffectivePrimary } from '../../../../services/hr/useEffectiveHrSource';
import { useAppleHealthConnectionStore } from '../../../../store/appleHealthConnectionStore';
import { useAppleHealthWriteAccessStore } from '../../../../store/appleHealthWriteAccessStore';
import { useAppleHealthConnection } from '../useAppleHealthConnection';

jest.mock('../../../../services/health/appleHealthAdapter', () => ({
  initWithWritePermissions: jest.fn(),
  readWriteAuthorizationStatuses: jest.fn(),
}));

jest.mock('../../../../services/hr/useEffectiveHrSource', () => ({ useEffectivePrimary: jest.fn() }));

const mockSetConnected = jest.fn();
const mockSetDisconnected = jest.fn();

jest.mock('../../../../store/appleHealthConnectionStore', () => ({
  useAppleHealthConnectionStore: jest.fn(),
}));

const mockInit = initWithWritePermissions as jest.Mock;
const mockReadStatuses = readWriteAuthorizationStatuses as jest.Mock;
const mockUseStore = useAppleHealthConnectionStore as unknown as jest.Mock;

const GRANTED = {
  HKWorkoutTypeIdentifier: 2,
  HKQuantityTypeIdentifierActiveEnergyBurned: 2,
  HKQuantityTypeIdentifierHeartRate: 2,
};
const HR_DENIED = { ...GRANTED, HKQuantityTypeIdentifierHeartRate: 1 };

type MockStoreState = {
  connected: boolean;
  setConnected: jest.Mock;
  setDisconnected: jest.Mock;
};

function mockConnected(connected: boolean) {
  mockUseStore.mockImplementation((selector: (s: MockStoreState) => unknown) =>
    selector({ connected, setConnected: mockSetConnected, setDisconnected: mockSetDisconnected }),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockConnected(false);
  (useEffectivePrimary as jest.Mock).mockReturnValue('watch');
  mockReadStatuses.mockReturnValue(GRANTED);
  useAppleHealthWriteAccessStore.setState({ statuses: null });
});

describe('useAppleHealthConnection', () => {
  it('returns isConnected from store', async () => {
    mockConnected(true);
    const { result } = await renderHook(() => useAppleHealthConnection());
    expect(result.current.isConnected).toBe(true);
  });

  describe('integration', () => {
    it('stays not connected whatever iOS reports', async () => {
      useAppleHealthWriteAccessStore.setState({ statuses: HR_DENIED });
      const { result } = await renderHook(() => useAppleHealthConnection());
      expect(result.current.integration).toEqual({ status: 'notConnected', hint: null });
    });

    it('stays connected while the grants are unread', async () => {
      mockConnected(true);
      const { result } = await renderHook(() => useAppleHealthConnection());
      expect(result.current.integration.status).toBe('connected');
    });

    it('needs access when a core write type is denied', async () => {
      mockConnected(true);
      useAppleHealthWriteAccessStore.setState({ statuses: HR_DENIED });
      const { result } = await renderHook(() => useAppleHealthConnection());
      expect(result.current.integration).toEqual({
        status: 'accessNeeded',
        hint: 'Turn on Heart Rate in Health',
      });
    });

    it('does not count Heart Rate without a heart-rate source', async () => {
      (useEffectivePrimary as jest.Mock).mockReturnValue(null);
      mockConnected(true);
      useAppleHealthWriteAccessStore.setState({ statuses: HR_DENIED });
      const { result } = await renderHook(() => useAppleHealthConnection());
      expect(result.current.integration.status).toBe('connected');
    });
  });

  describe('connect', () => {
    it('asks iOS again, flips the store flag, re-reads the grants and returns success', async () => {
      mockInit.mockResolvedValue(undefined);
      mockSetConnected.mockResolvedValue(undefined);
      const { result } = await renderHook(() => useAppleHealthConnection());

      const outcome = await act(() => result.current.connect());

      expect(outcome).toEqual({ success: true });
      expect(mockInit).toHaveBeenCalledWith({ refresh: true });
      expect(mockSetConnected).toHaveBeenCalled();
      expect(useAppleHealthWriteAccessStore.getState().statuses).toEqual(GRANTED);
    });

    it('returns the recovery steps when a core type is still denied after the request', async () => {
      mockInit.mockResolvedValue(undefined);
      mockSetConnected.mockResolvedValue(undefined);
      mockReadStatuses.mockReturnValue(HR_DENIED);
      const { result } = await renderHook(() => useAppleHealthConnection());

      const outcome = await act(() => result.current.connect());

      expect(outcome.success).toBe(true);
      expect(outcome.recoveryMessage).toContain("Omni Bike can't save Heart Rate to Apple Health.");
    });

    it('returns failure when initWithWritePermissions throws', async () => {
      mockInit.mockRejectedValue(new Error('permission denied'));
      const { result } = await renderHook(() => useAppleHealthConnection());

      const outcome = await act(() => result.current.connect());

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toContain('permission denied');
      expect(mockSetConnected).not.toHaveBeenCalled();
    });
  });

  describe('disconnect', () => {
    it('flips store flag and returns success', async () => {
      mockSetDisconnected.mockResolvedValue(undefined);
      const { result } = await renderHook(() => useAppleHealthConnection());

      const outcome = await act(() => result.current.disconnect());

      expect(outcome.success).toBe(true);
      expect(mockSetDisconnected).toHaveBeenCalled();
    });

    it('returns failure when setDisconnected throws', async () => {
      mockSetDisconnected.mockRejectedValue(new Error('storage error'));
      const { result } = await renderHook(() => useAppleHealthConnection());

      const outcome = await act(() => result.current.disconnect());

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toContain('storage error');
    });
  });
});
