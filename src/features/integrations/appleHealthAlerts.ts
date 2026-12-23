import { Alert } from 'react-native';

import type { AppleHealthConnectResult } from './hooks/useAppleHealthConnection';

export function alertAppleHealthConnection({ success, errorMessage, recoveryMessage }: AppleHealthConnectResult): void {
  if (!success) {
    Alert.alert('Connection Failed', errorMessage ?? 'Could not connect to Apple Health.');
  } else if (recoveryMessage) {
    Alert.alert('Apple Health Access', recoveryMessage);
  }
}
