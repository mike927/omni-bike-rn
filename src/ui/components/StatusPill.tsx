import { deviceStatusLabel, deviceStatusTone, type DeviceStatus } from '../../types/deviceStatus';
import { TonePill } from './TonePill';

interface StatusPillProps {
  readonly status: DeviceStatus;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

export function StatusPill({ status, accessibilityLabel, testID }: StatusPillProps) {
  return (
    <TonePill
      tone={deviceStatusTone(status)}
      label={deviceStatusLabel(status)}
      pulsing={status === 'connecting'}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    />
  );
}
