import { useSavedGearStore } from '../savedGearStore';
import * as gearStorage from '../../services/gear/gearStorage';
import type { SavedDevice } from '../../types/gear';

jest.mock('../../services/gear/gearStorage');

const mockLoadSavedGear = gearStorage.loadSavedGear as jest.Mock;
const mockSaveBikeDevice = gearStorage.saveBikeDevice as jest.Mock;
const mockSaveHrDevice = gearStorage.saveHrDevice as jest.Mock;
const mockRemoveBikeDevice = gearStorage.removeBikeDevice as jest.Mock;
const mockRemoveHrDevice = gearStorage.removeHrDevice as jest.Mock;

const bike: SavedDevice = { id: 'bike-uuid', name: 'Zipro Rave', type: 'bike' };
const hr: SavedDevice = { id: 'hr-uuid', name: 'Garmin HRM', type: 'hr' };

beforeEach(() => {
  useSavedGearStore.setState({
    savedBike: null,
    savedHrSource: null,
    hydrated: false,
    bikeReconnectState: 'idle',
    hrReconnectState: 'idle',
    bikeAutoReconnectSuppressed: false,
    hrAutoReconnectSuppressed: false,
  });
  mockSaveBikeDevice.mockResolvedValue(undefined);
  mockSaveHrDevice.mockResolvedValue(undefined);
  mockRemoveBikeDevice.mockResolvedValue(undefined);
  mockRemoveHrDevice.mockResolvedValue(undefined);
});

describe('hydrate', () => {
  it('loads gear from storage and sets hydrated', async () => {
    mockLoadSavedGear.mockResolvedValue({ savedBike: bike, savedHrSource: hr });
    await useSavedGearStore.getState().hydrate();
    const state = useSavedGearStore.getState();
    expect(state.savedBike).toEqual(bike);
    expect(state.savedHrSource).toEqual(hr);
    expect(state.hydrated).toBe(true);
  });

  it('finishes hydration without confirming a missing bike after a read failure', async () => {
    mockLoadSavedGear.mockResolvedValue(null);
    await useSavedGearStore.getState().hydrate();
    expect(useSavedGearStore.getState()).toMatchObject({ hydrated: true, hasGearReadFailed: true, savedBike: null });
    await useSavedGearStore.getState().persistBike(bike);
    expect(useSavedGearStore.getState().hasGearReadFailed).toBe(false);
  });

  it('does not reload if already hydrated', async () => {
    mockLoadSavedGear.mockResolvedValue({ savedBike: bike, savedHrSource: null });
    useSavedGearStore.setState({ hydrated: true });
    await useSavedGearStore.getState().hydrate();
    expect(mockLoadSavedGear).not.toHaveBeenCalled();
  });
});

describe('persistBike', () => {
  it('persists to storage and updates state', async () => {
    await useSavedGearStore.getState().persistBike(bike);
    expect(mockSaveBikeDevice).toHaveBeenCalledWith(bike);
    expect(useSavedGearStore.getState().savedBike).toEqual(bike);
    expect(useSavedGearStore.getState().bikeReconnectState).toBe('connected');
    expect(useSavedGearStore.getState().bikeAutoReconnectSuppressed).toBe(false);
  });
});

describe('persistHr', () => {
  it('persists to storage and updates state', async () => {
    await useSavedGearStore.getState().persistHr(hr);
    expect(mockSaveHrDevice).toHaveBeenCalledWith(hr);
    expect(useSavedGearStore.getState().savedHrSource).toEqual(hr);
    expect(useSavedGearStore.getState().hrReconnectState).toBe('connected');
    expect(useSavedGearStore.getState().hrAutoReconnectSuppressed).toBe(false);
  });
});

describe('removeBike', () => {
  it('forgets from storage, clears state, resets reconnect state', async () => {
    useSavedGearStore.setState({ savedBike: bike, bikeReconnectState: 'connected' });
    await useSavedGearStore.getState().removeBike();
    expect(mockRemoveBikeDevice).toHaveBeenCalled();
    const state = useSavedGearStore.getState();
    expect(state.savedBike).toBeNull();
    expect(state.bikeReconnectState).toBe('idle');
    expect(state.bikeAutoReconnectSuppressed).toBe(false);
  });
});

describe('removeHr', () => {
  it('forgets from storage, clears state, resets reconnect state', async () => {
    useSavedGearStore.setState({ savedHrSource: hr, hrReconnectState: 'failed' });
    await useSavedGearStore.getState().removeHr();
    expect(mockRemoveHrDevice).toHaveBeenCalled();
    const state = useSavedGearStore.getState();
    expect(state.savedHrSource).toBeNull();
    expect(state.hrReconnectState).toBe('idle');
    expect(state.hrAutoReconnectSuppressed).toBe(false);
  });
});

describe('reconnect state transitions', () => {
  it('transitions bike reconnect state correctly', () => {
    useSavedGearStore.getState().setBikeReconnectState('connecting');
    expect(useSavedGearStore.getState().bikeReconnectState).toBe('connecting');
    useSavedGearStore.getState().setBikeReconnectState('connected');
    expect(useSavedGearStore.getState().bikeReconnectState).toBe('connected');
    useSavedGearStore.getState().setBikeReconnectState('failed');
    expect(useSavedGearStore.getState().bikeReconnectState).toBe('failed');
    useSavedGearStore.getState().setBikeReconnectState('disconnected');
    expect(useSavedGearStore.getState().bikeReconnectState).toBe('disconnected');
    useSavedGearStore.getState().setBikeReconnectState('idle');
    expect(useSavedGearStore.getState().bikeReconnectState).toBe('idle');
  });

  it('transitions HR reconnect state correctly', () => {
    useSavedGearStore.getState().setHrReconnectState('connecting');
    expect(useSavedGearStore.getState().hrReconnectState).toBe('connecting');
    useSavedGearStore.getState().setHrReconnectState('failed');
    expect(useSavedGearStore.getState().hrReconnectState).toBe('failed');
    useSavedGearStore.getState().setHrReconnectState('disconnected');
    expect(useSavedGearStore.getState().hrReconnectState).toBe('disconnected');
  });

  it('tracks auto-reconnect suppression flags', () => {
    useSavedGearStore.getState().setBikeAutoReconnectSuppressed(true);
    useSavedGearStore.getState().setHrAutoReconnectSuppressed(true);

    expect(useSavedGearStore.getState().bikeAutoReconnectSuppressed).toBe(true);
    expect(useSavedGearStore.getState().hrAutoReconnectSuppressed).toBe(true);

    useSavedGearStore.getState().setBikeAutoReconnectSuppressed(false);
    useSavedGearStore.getState().setHrAutoReconnectSuppressed(false);

    expect(useSavedGearStore.getState().bikeAutoReconnectSuppressed).toBe(false);
    expect(useSavedGearStore.getState().hrAutoReconnectSuppressed).toBe(false);
  });
});
