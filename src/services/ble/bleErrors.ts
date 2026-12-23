const OPERATION_TIMED_OUT_MESSAGE = 'Operation timed out';
const OPERATION_CANCELLED_ERROR_CODE = 2;
const DEVICE_DISCONNECTED_ERROR_CODE = 201;
const DEVICE_NOT_CONNECTED_ERROR_CODE = 205;

interface BleError extends Error {
  errorCode?: number;
}

/** Thrown by connectBike/connectHr when a connect attempt is already in flight. */
export class ConnectInProgressError extends Error {
  constructor(kind: 'bike' | 'hr') {
    super(`A ${kind} connect attempt is already in progress`);
    this.name = 'ConnectInProgressError';
  }
}

export function isConnectInProgressError(error: unknown): boolean {
  return error instanceof ConnectInProgressError;
}

export function isExpectedBleConnectTimeoutError(error: unknown): boolean {
  return error instanceof Error && error.message.includes(OPERATION_TIMED_OUT_MESSAGE);
}

export function isExpectedBleDisconnectError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const bleError: BleError = error;

  return (
    bleError.errorCode === OPERATION_CANCELLED_ERROR_CODE ||
    bleError.message.includes('Operation was cancelled') ||
    bleError.errorCode === DEVICE_DISCONNECTED_ERROR_CODE ||
    bleError.message.includes('was disconnected') ||
    bleError.errorCode === DEVICE_NOT_CONNECTED_ERROR_CODE ||
    bleError.message.includes('is not connected')
  );
}
