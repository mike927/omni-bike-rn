import { bleManager } from './bleClient';
import { BLE_CONNECT_TIMEOUT_MS } from './bleConnectionUtils';
import { isExpectedBleConnectTimeoutError, isExpectedBleDisconnectError } from './bleErrors';
import type { GearValidationResult, ValidationFailureReason } from '../../types/gear';
import {
  FTMS_INDOOR_BIKE_DATA_UUID,
  FTMS_SERVICE_UUID,
  HR_MEASUREMENT_CHARACTERISTIC_UUID,
  HR_SERVICE_UUID,
} from './bleUuids';

async function disconnect(deviceId: string): Promise<void> {
  try {
    await bleManager.cancelDeviceConnection(deviceId);
  } catch (error: unknown) {
    if (!isExpectedBleDisconnectError(error)) {
      console.error('[bleDeviceValidator] Disconnect error:', error);
    }
  }
}

// Reaches a connect that is still waiting for the device too: it rejects, so the validation settles at once.
export function cancelDeviceValidation(deviceId: string): Promise<void> {
  return disconnect(deviceId);
}

interface RequiredGatt {
  readonly logName: string;
  readonly serviceUuid: string;
  readonly characteristicUuid: string;
  readonly missingService: ValidationFailureReason;
  readonly missingCharacteristic: ValidationFailureReason;
}

// A valid device stays connected: the adapter reuses that connection.
async function validateDevice(deviceId: string, required: RequiredGatt): Promise<GearValidationResult> {
  let connected = false;
  try {
    const device = await bleManager.connectToDevice(deviceId, { timeout: BLE_CONNECT_TIMEOUT_MS });
    connected = true;
    await device.discoverAllServicesAndCharacteristics();

    const services = await device.services();
    const serviceUuids = services.map((service) => service.uuid.toLowerCase());

    if (!serviceUuids.includes(required.serviceUuid)) {
      await disconnect(deviceId);
      return { valid: false, reason: required.missingService };
    }

    const characteristics = await device.characteristicsForService(required.serviceUuid);
    const characteristicUuids = characteristics.map((characteristic) => characteristic.uuid.toLowerCase());

    if (!characteristicUuids.includes(required.characteristicUuid)) {
      await disconnect(deviceId);
      return { valid: false, reason: required.missingCharacteristic };
    }

    return { valid: true };
  } catch (error: unknown) {
    if (!isExpectedBleDisconnectError(error) && !isExpectedBleConnectTimeoutError(error)) {
      console.error(`[bleDeviceValidator] ${required.logName} validation error:`, error);
    }
    if (connected) {
      await disconnect(deviceId);
    }
    return { valid: false, reason: 'connection_failed' };
  }
}

export function validateBikeDevice(deviceId: string): Promise<GearValidationResult> {
  return validateDevice(deviceId, {
    logName: 'Bike',
    serviceUuid: FTMS_SERVICE_UUID,
    characteristicUuid: FTMS_INDOOR_BIKE_DATA_UUID,
    missingService: 'missing_ftms_service',
    missingCharacteristic: 'missing_indoor_bike_characteristic',
  });
}

export function validateHrDevice(deviceId: string): Promise<GearValidationResult> {
  return validateDevice(deviceId, {
    logName: 'HR',
    serviceUuid: HR_SERVICE_UUID,
    characteristicUuid: HR_MEASUREMENT_CHARACTERISTIC_UUID,
    missingService: 'missing_hr_service',
    missingCharacteristic: 'missing_hr_characteristic',
  });
}
