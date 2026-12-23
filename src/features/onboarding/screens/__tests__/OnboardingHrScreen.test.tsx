import { fireEvent, render, screen } from '@testing-library/react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { WATCH_HR_UNAVAILABLE_HINT } from '../../../../services/hr/hrStatus';
import { useAutoReconnect } from '../../../gear/hooks/useAutoReconnect';
import { useSavedGear } from '../../../gear/hooks/useSavedGear';
import { useWatchHrControls } from '../../../gear/hooks/useWatchHrControls';
import { useDeviceConnection } from '../../../training/hooks/useDeviceConnection';
import { OnboardingHrScreen } from '../OnboardingHrScreen';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  useFocusEffect: jest.fn(),
}));
jest.mock('../../../gear/hooks/useSavedGear', () => ({ useSavedGear: jest.fn() }));
jest.mock('../../../gear/hooks/useAutoReconnect', () => ({ useAutoReconnect: jest.fn() }));
jest.mock('../../../gear/hooks/useWatchHrControls', () => ({ useWatchHrControls: jest.fn() }));
jest.mock('../../../training/hooks/useDeviceConnection', () => ({ useDeviceConnection: jest.fn() }));
const STRAP = { name: 'Polar H10 8C2D1E' };

describe('OnboardingHrScreen', () => {
  const back = jest.fn();
  const push = jest.fn();
  const persistPrimary = jest.fn();
  let savedHrSource: { name: string } | null;
  let watchAvailability: string;
  let focusCallbacks: (() => void)[];

  function mockHooks() {
    (useSavedGear as jest.Mock).mockReturnValue({ savedHrSource });
    (useDeviceConnection as jest.Mock).mockReturnValue({ hrConnected: false, watchAvailability });
    (useAutoReconnect as jest.Mock).mockReturnValue({ hrReconnectState: 'idle' });
    (useWatchHrControls as jest.Mock).mockReturnValue({ effectivePrimary: 'watch', persistPrimary });
  }

  beforeEach(() => {
    savedHrSource = null;
    watchAvailability = 'connected';
    focusCallbacks = [];
    (useRouter as jest.Mock).mockReturnValue({ back, push });
    (useFocusEffect as jest.Mock).mockImplementation((callback: () => void) => {
      focusCallbacks.push(callback);
    });
    mockHooks();
  });

  function runFocus() {
    focusCallbacks[focusCallbacks.length - 1]?.();
  }

  it('selects the watch when its card is pressed', async () => {
    await render(<OnboardingHrScreen />);
    await fireEvent.press(screen.getByText('Apple Watch'));
    expect(persistPrimary).toHaveBeenCalledWith('watch');
  });

  it('selects a saved strap when its card is pressed', async () => {
    savedHrSource = STRAP;
    mockHooks();
    await render(<OnboardingHrScreen />);
    await fireEvent.press(screen.getByText(STRAP.name));
    expect(persistPrimary).toHaveBeenCalledWith('bluetooth');
  });

  it('makes a newly saved strap primary on focus', async () => {
    const view = await render(<OnboardingHrScreen />);
    savedHrSource = STRAP;
    mockHooks();
    await view.rerender(<OnboardingHrScreen />);
    runFocus();
    expect(persistPrimary).toHaveBeenCalledTimes(1);
    expect(persistPrimary).toHaveBeenCalledWith('bluetooth');
  });

  it('does not change primary on focus when the strap was already saved', async () => {
    savedHrSource = STRAP;
    mockHooks();
    await render(<OnboardingHrScreen />);
    runFocus();
    expect(persistPrimary).not.toHaveBeenCalled();
  });

  it('routes Add Bluetooth HR to pairing', async () => {
    await render(<OnboardingHrScreen />);
    await fireEvent.press(screen.getByText('Add Bluetooth HR'));
    expect(push).toHaveBeenCalledWith('/onboarding-gear-setup?target=hr');
  });

  it('shows the watch hint when the watch is unavailable', async () => {
    watchAvailability = 'unavailable';
    mockHooks();
    await render(<OnboardingHrScreen />);
    expect(screen.getByText(WATCH_HR_UNAVAILABLE_HINT)).toBeTruthy();
  });

  it('Done goes back', async () => {
    await render(<OnboardingHrScreen />);
    await fireEvent.press(screen.getByText('Done'));
    expect(back).toHaveBeenCalledTimes(1);
  });
});
