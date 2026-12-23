import Storage from 'expo-sqlite/kv-store';

import { loadSavedGear, saveBikeDevice, saveHrDevice, removeBikeDevice, removeHrDevice } from '../gearStorage';
import type { SavedDevice } from '../../../types/gear';

const mockGetItem = Storage.getItem as jest.Mock;
const mockSetItem = Storage.setItem as jest.Mock;

const bike: SavedDevice = { id: 'bike-uuid', name: 'Zipro Rave', type: 'bike' };
const hr: SavedDevice = { id: 'hr-uuid', name: 'Garmin HRM', type: 'hr' };

beforeEach(() => {
  mockSetItem.mockResolvedValue(undefined);
});

describe('loadSavedGear', () => {
  it('returns defaults when nothing is stored', async () => {
    mockGetItem.mockResolvedValue(null);
    const gear = await loadSavedGear();
    expect(gear).toEqual({ savedBike: null, savedHrSource: null });
  });

  it('returns parsed gear when stored', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ savedBike: bike, savedHrSource: hr }));
    const gear = await loadSavedGear();
    expect(gear).toEqual({ savedBike: bike, savedHrSource: hr });
  });

  it('returns defaults when storage throws', async () => {
    mockGetItem.mockRejectedValue(new Error('storage failure'));
    const gear = await loadSavedGear();
    expect(gear).toEqual({ savedBike: null, savedHrSource: null });
  });
});

describe('saveBikeDevice', () => {
  it('saves bike while preserving existing HR source', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ savedBike: null, savedHrSource: hr }));
    await saveBikeDevice(bike);
    expect(mockSetItem).toHaveBeenCalledWith('omni:savedGear', JSON.stringify({ savedBike: bike, savedHrSource: hr }));
  });
});

describe('saveHrDevice', () => {
  it('saves HR source while preserving existing bike', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ savedBike: bike, savedHrSource: null }));
    await saveHrDevice(hr);
    expect(mockSetItem).toHaveBeenCalledWith('omni:savedGear', JSON.stringify({ savedBike: bike, savedHrSource: hr }));
  });
});

describe('removeBikeDevice', () => {
  it('clears bike while preserving HR source', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ savedBike: bike, savedHrSource: hr }));
    await removeBikeDevice();
    expect(mockSetItem).toHaveBeenCalledWith('omni:savedGear', JSON.stringify({ savedBike: null, savedHrSource: hr }));
  });
});

describe('removeHrDevice', () => {
  it('clears HR source while preserving bike', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ savedBike: bike, savedHrSource: hr }));
    await removeHrDevice();
    expect(mockSetItem).toHaveBeenCalledWith(
      'omni:savedGear',
      JSON.stringify({ savedBike: bike, savedHrSource: null }),
    );
  });
});

describe('a failed read during a write', () => {
  it.each([
    ['saving a bike', () => saveBikeDevice({ ...bike, id: '6E400001-B5A3-F393-E0A9-E50E24DCCA9E' })],
    ['saving an HR source', () => saveHrDevice({ ...hr, id: '0F0E3C52-7D1B-4B7E-9B0E-2C1D5A6F8E11' })],
    ['removing the bike', () => removeBikeDevice()],
    ['removing the HR source', () => removeHrDevice()],
  ])('rejects and keeps the stored gear when %s', async (_action, write) => {
    let stored = JSON.stringify({ savedBike: bike, savedHrSource: hr });
    mockSetItem.mockImplementation((_key: string, value: string) => {
      stored = value;
      return Promise.resolve();
    });
    mockGetItem.mockImplementation(() => Promise.resolve(stored));
    mockGetItem.mockRejectedValueOnce(new Error('storage failure'));

    const outcome = await write().then(
      () => 'saved',
      () => 'rejected',
    );

    expect(await loadSavedGear()).toEqual({ savedBike: bike, savedHrSource: hr });
    expect(outcome).toBe('rejected');
  });
});

describe('an unparsable stored record', () => {
  it('starts the next write from defaults', async () => {
    jest.spyOn(console, 'error').mockImplementationOnce(() => undefined);
    mockGetItem.mockResolvedValue('{not json');
    await saveHrDevice(hr);
    expect(mockSetItem).toHaveBeenCalledWith('omni:savedGear', JSON.stringify({ savedBike: null, savedHrSource: hr }));
  });
});

describe('round-trip', () => {
  it('saves and loads gear correctly', async () => {
    let stored: string | null = null;
    mockSetItem.mockImplementation((_key: string, value: string) => {
      stored = value;
      return Promise.resolve();
    });
    mockGetItem.mockImplementation(() => Promise.resolve(stored));

    await saveBikeDevice(bike);
    await saveHrDevice(hr);

    const gear = await loadSavedGear();
    expect(gear).toEqual({ savedBike: bike, savedHrSource: hr });
  });
});
