import { renderHook } from '@testing-library/react-native';

import { isAppleHealthSupported } from '../../../../services/health/isAppleHealthSupported';
import { isAppleWatchAvailable } from '../../../../services/watch/isAppleWatchAvailable';
import { useAutoReconnect } from '../../../gear/hooks/useAutoReconnect';
import { useSavedGear } from '../../../gear/hooks/useSavedGear';
import { useWatchHrControls } from '../../../gear/hooks/useWatchHrControls';
import { useAppleHealthConnection } from '../../../integrations/hooks/useAppleHealthConnection';
import { useDeviceConnection } from '../../../training/hooks/useDeviceConnection';
import { useOnboardingRows } from '../useOnboardingRows';

jest.mock('../../../gear/hooks/useSavedGear', () => ({ useSavedGear: jest.fn() }));
jest.mock('../../../gear/hooks/useAutoReconnect', () => ({ useAutoReconnect: jest.fn() }));
jest.mock('../../../gear/hooks/useWatchHrControls', () => ({ useWatchHrControls: jest.fn() }));
jest.mock('../../../training/hooks/useDeviceConnection', () => ({ useDeviceConnection: jest.fn() }));
jest.mock('../../../integrations/hooks/useAppleHealthConnection', () => ({ useAppleHealthConnection: jest.fn() }));
jest.mock('../../../../services/watch/isAppleWatchAvailable', () => ({ isAppleWatchAvailable: jest.fn() }));
jest.mock('../../../../services/health/isAppleHealthSupported', () => ({ isAppleHealthSupported: jest.fn() }));
jest.mock('../../../../services/watch/watchRideStart', () => ({
  useWatchRideLink: jest.fn((selector: (state: object) => unknown) => selector({ access: undefined })),
}));

describe('useOnboardingRows', () => {
  function mockHooks(overrides: { bike?: { name: string } | null; watchAvailability?: string } = {}) {
    (isAppleWatchAvailable as jest.Mock).mockReturnValue(true);
    (isAppleHealthSupported as jest.Mock).mockReturnValue(true);
    (useSavedGear as jest.Mock).mockReturnValue({ savedBike: overrides.bike ?? null, savedHrSource: null });
    (useDeviceConnection as jest.Mock).mockReturnValue({
      bikeConnected: overrides.bike !== undefined && overrides.bike !== null,
      hrConnected: false,
      watchAvailability: overrides.watchAvailability ?? 'connected',
    });
    (useAutoReconnect as jest.Mock).mockReturnValue({ bikeReconnectState: 'idle', hrReconnectState: 'idle' });
    (useWatchHrControls as jest.Mock).mockReturnValue({ effectivePrimary: 'watch' });
    (useAppleHealthConnection as jest.Mock).mockReturnValue({
      integration: { status: 'notConnected', hint: null },
    });
  }

  it('feeds live statuses into the rows', async () => {
    mockHooks({ bike: { name: 'KICKR CORE 5A1F' } });
    const { result } = await renderHook(() => useOnboardingRows());
    const bike = result.current.sections[0]?.rows[0];
    expect(bike).toMatchObject({ id: 'bike', name: 'KICKR CORE 5A1F', pill: { kind: 'device', status: 'ready' } });
    expect(result.current.watchSupported).toBe(true);
    expect(result.current.ready).toBe(2);
    expect(result.current.total).toBe(4);
  });

  it('keeps the generic heart-rate row when the watch is unavailable', async () => {
    mockHooks({ watchAvailability: 'unavailable' });
    const { result } = await renderHook(() => useOnboardingRows());
    expect(result.current.sections[0]?.rows[1]).toMatchObject({ id: 'hr', name: 'Heart rate' });
  });
});
