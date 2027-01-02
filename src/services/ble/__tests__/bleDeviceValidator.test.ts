import { bleManager } from '../bleClient';
import { cancelDeviceValidation, validateBikeDevice, validateHrDevice } from '../bleDeviceValidator';
import {
  FTMS_INDOOR_BIKE_DATA_UUID,
  FTMS_MACHINE_STATUS_UUID,
  FTMS_SERVICE_UUID,
  HR_MEASUREMENT_CHARACTERISTIC_UUID,
  HR_SERVICE_UUID,
} from '../bleUuids';

const mockServices = jest.fn();
const mockCharacteristicsForService = jest.fn();
const mockDiscoverAllServicesAndCharacteristics = jest.fn();
const mockCancelDeviceConnection = jest.fn();

const mockDevice = {
  discoverAllServicesAndCharacteristics: mockDiscoverAllServicesAndCharacteristics,
  services: mockServices,
  characteristicsForService: mockCharacteristicsForService,
};

const mockConnectToDevice = bleManager.connectToDevice as jest.Mock;
const mockCancel = bleManager.cancelDeviceConnection as jest.Mock;
const OTHER_HR_CHARACTERISTIC_UUID = '00002a38-0000-1000-8000-00805f9b34fb';

beforeEach(() => {
  mockConnectToDevice.mockResolvedValue(mockDevice);
  mockDiscoverAllServicesAndCharacteristics.mockResolvedValue(mockDevice);
  mockCancelDeviceConnection.mockResolvedValue(undefined);
  mockCancel.mockResolvedValue(undefined);
});

describe('validateBikeDevice', () => {
  it('returns valid when FTMS service and indoor bike characteristic are present', async () => {
    mockServices.mockResolvedValue([{ uuid: FTMS_SERVICE_UUID }]);
    mockCharacteristicsForService.mockResolvedValue([{ uuid: FTMS_INDOOR_BIKE_DATA_UUID }]);

    const result = await validateBikeDevice('device-1');

    expect(result).toEqual({ valid: true });
    // Connection stays alive for the adapter to reuse
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('returns missing_ftms_service when FTMS service is absent', async () => {
    mockServices.mockResolvedValue([{ uuid: HR_SERVICE_UUID }]);

    const result = await validateBikeDevice('device-1');

    expect(result).toEqual({ valid: false, reason: 'missing_ftms_service' });
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('returns missing_indoor_bike_characteristic when FTMS present but char missing', async () => {
    mockServices.mockResolvedValue([{ uuid: FTMS_SERVICE_UUID }]);
    mockCharacteristicsForService.mockResolvedValue([{ uuid: FTMS_MACHINE_STATUS_UUID }]);

    const result = await validateBikeDevice('device-1');

    expect(result).toEqual({ valid: false, reason: 'missing_indoor_bike_characteristic' });
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('dials once and gives the device 10 seconds to answer', async () => {
    mockConnectToDevice.mockRejectedValue(new Error('Operation timed out'));

    const result = await validateBikeDevice('device-1');

    expect(result).toEqual({ valid: false, reason: 'connection_failed' });
    expect(mockConnectToDevice).toHaveBeenCalledTimes(1);
    expect(mockConnectToDevice).toHaveBeenCalledWith('device-1', { timeout: 10_000 });
  });

  it('returns connection_failed when service discovery fails', async () => {
    mockDiscoverAllServicesAndCharacteristics.mockRejectedValue(new Error('discovery failed'));

    const result = await validateBikeDevice('device-1');

    expect(result).toEqual({ valid: false, reason: 'connection_failed' });
    // The app may have held this connection before the check.
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('returns connection_failed when the device cannot be connected', async () => {
    mockConnectToDevice.mockRejectedValue(new Error('connection failed'));

    const result = await validateBikeDevice('device-1');

    expect(result).toEqual({ valid: false, reason: 'connection_failed' });
    expect(mockCancel).not.toHaveBeenCalled();
  });
});

describe('validateHrDevice', () => {
  it('returns valid when HR service and measurement characteristic are present', async () => {
    mockServices.mockResolvedValue([{ uuid: HR_SERVICE_UUID }]);
    mockCharacteristicsForService.mockResolvedValue([{ uuid: HR_MEASUREMENT_CHARACTERISTIC_UUID }]);

    const result = await validateHrDevice('device-2');

    expect(result).toEqual({ valid: true });
    // Connection stays alive for the adapter to reuse
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('returns missing_hr_service when HR service is absent', async () => {
    mockServices.mockResolvedValue([{ uuid: FTMS_SERVICE_UUID }]);

    const result = await validateHrDevice('device-2');

    expect(result).toEqual({ valid: false, reason: 'missing_hr_service' });
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('returns missing_hr_characteristic when HR service present but char missing', async () => {
    mockServices.mockResolvedValue([{ uuid: HR_SERVICE_UUID }]);
    mockCharacteristicsForService.mockResolvedValue([{ uuid: OTHER_HR_CHARACTERISTIC_UUID }]);

    const result = await validateHrDevice('device-2');

    expect(result).toEqual({ valid: false, reason: 'missing_hr_characteristic' });
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('returns connection_failed when the device cannot be connected', async () => {
    mockConnectToDevice.mockRejectedValue(new Error('connection failed'));

    const result = await validateHrDevice('device-2');

    expect(result).toEqual({ valid: false, reason: 'connection_failed' });
    expect(mockCancel).not.toHaveBeenCalled();
  });
});

describe('cancelDeviceValidation', () => {
  it('cancels the pending connection', async () => {
    await cancelDeviceValidation('device-1');

    expect(mockCancel).toHaveBeenCalledWith('device-1');
  });

  it('settles when the cancelled attempt had no connection yet', async () => {
    mockCancel.mockRejectedValue(new Error('Operation was cancelled'));

    await expect(cancelDeviceValidation('device-1')).resolves.toBeUndefined();
  });
});
