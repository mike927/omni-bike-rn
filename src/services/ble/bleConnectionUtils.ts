import type { Device } from 'react-native-ble-plx';

import { bleManager } from './bleClient';
import { isExpectedBleConnectTimeoutError, isExpectedBleDisconnectError } from './bleErrors';
import type { BleConnectionOptions } from './BleConnectionOptions';

export const BLE_CONNECT_TIMEOUT_MS = 10000;
const BLE_DISCONNECT_TIMEOUT_MS = 5000;
const BLE_DISCONNECT_POLL_INTERVAL_MS = 100;
const BLE_RECONNECT_RETRY_DELAY_MS = 500;

interface ConnectToBleDeviceOptions extends BleConnectionOptions {
  connectedServiceUuids?: string[];
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function forceCancelBleConnection(deviceId: string): Promise<void> {
  try {
    await bleManager.cancelDeviceConnection(deviceId);
  } catch (error: unknown) {
    if (!isExpectedBleDisconnectError(error)) {
      throw error;
    }
  }
}

async function connectToBleDeviceWithTimeoutRecovery(deviceId: string): Promise<Device> {
  try {
    return await bleManager.connectToDevice(deviceId, { timeout: BLE_CONNECT_TIMEOUT_MS });
  } catch (error: unknown) {
    if (!isExpectedBleConnectTimeoutError(error)) {
      throw error;
    }

    await forceCancelBleConnection(deviceId);
    await waitForBleDeviceDisconnect(deviceId);
    await delay(BLE_RECONNECT_RETRY_DELAY_MS);

    return bleManager.connectToDevice(deviceId, { timeout: BLE_CONNECT_TIMEOUT_MS });
  }
}

export async function waitForBleDeviceDisconnect(
  deviceId: string,
  timeoutMs: number = BLE_DISCONNECT_TIMEOUT_MS,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() <= deadline) {
    const stillConnected = await bleManager.isDeviceConnected(deviceId);
    if (!stillConnected) {
      return;
    }

    await delay(BLE_DISCONNECT_POLL_INTERVAL_MS);
  }

  throw new Error(`Timed out disconnecting BLE device ${deviceId}`);
}

async function prepareBleDeviceForConnection(deviceId: string): Promise<void> {
  const alreadyConnected = await bleManager.isDeviceConnected(deviceId);
  if (!alreadyConnected) {
    return;
  }

  try {
    await bleManager.cancelDeviceConnection(deviceId);
  } catch (error: unknown) {
    if (!isExpectedBleDisconnectError(error)) {
      throw error;
    }
  }

  await waitForBleDeviceDisconnect(deviceId);
}

export async function connectToBleDeviceWithOptions(
  deviceId: string,
  options?: ConnectToBleDeviceOptions,
): Promise<Device> {
  if (options?.reuseExistingConnection) {
    const alreadyConnected = await bleManager.isDeviceConnected(deviceId);

    if (alreadyConnected && options.connectedServiceUuids !== undefined && options.connectedServiceUuids.length > 0) {
      const connectedDevice =
        (await bleManager.connectedDevices(options.connectedServiceUuids)).find((device) => device.id === deviceId) ??
        null;

      if (connectedDevice) {
        return connectedDevice;
      }
    }
  }

  await prepareBleDeviceForConnection(deviceId);
  return connectToBleDeviceWithTimeoutRecovery(deviceId);
}
