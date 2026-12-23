import type { GearType, ValidationFailureReason } from '../../../types/gear';
import type { NearbyDeviceRowState } from '../components/NearbyDeviceRow.types';
import type { GearSetupStep } from '../hooks/useGearSetup';

const INCOMPATIBILITY_MESSAGES: Record<ValidationFailureReason, string> = {
  missing_ftms_service:
    'This device does not support the Fitness Machine Service (FTMS). Only FTMS-compatible bike trainers can be used.',
  missing_indoor_bike_characteristic:
    'This device uses FTMS but does not broadcast indoor bike data. It may be a different type of fitness machine.',
  missing_hr_service:
    'This device is not broadcasting a standard Bluetooth heart-rate signal. Only Bluetooth HR monitors and watches in broadcast or HR sensor mode are supported — if you are pairing a watch, make sure broadcast mode is enabled (see hint below).',
  missing_hr_characteristic: 'This device has the HR service but is missing the HR Measurement characteristic.',
  connection_failed:
    'Could not complete the Bluetooth connection. Make sure the device is awake and in sensor mode, then try again.',
  connection_lost: 'The bike disconnected before sending data. Keep it awake and close to your phone, then try again.',
  no_live_signal:
    'Device connected but no data arrived within 8 seconds. Make sure it is awake and actively sending data, then try again.',
};

const HR_BROADCAST_HINT_ERRORS: ReadonlySet<ValidationFailureReason> = new Set<ValidationFailureReason>([
  'missing_hr_service',
  'missing_hr_characteristic',
  'no_live_signal',
]);

const PAIRING_STEPS: ReadonlySet<GearSetupStep> = new Set<GearSetupStep>([
  'validating',
  'connecting',
  'awaiting_signal',
]);

interface NearbyDeviceRowInput {
  readonly isSelected: boolean;
  readonly target: GearType;
  readonly step: GearSetupStep;
  readonly validationError: ValidationFailureReason | null;
}

interface NearbyDeviceRowView {
  readonly state: NearbyDeviceRowState;
  /** Locked while another device pairs, so a second selection can't race the first on shared hook state. */
  readonly disabled: boolean;
  readonly errorMessage: string | null;
  readonly showsBroadcastHint: boolean;
}

function deriveRowState(isSelected: boolean, step: GearSetupStep): NearbyDeviceRowState {
  if (!isSelected) {
    return 'idle';
  }
  if (step === 'error') {
    return 'error';
  }
  return PAIRING_STEPS.has(step) ? 'connecting' : 'idle';
}

export function deriveNearbyDeviceRow({
  isSelected,
  target,
  step,
  validationError,
}: NearbyDeviceRowInput): NearbyDeviceRowView {
  const state = deriveRowState(isSelected, step);
  const rowError = state === 'error' ? validationError : null;

  return {
    state,
    disabled: state === 'idle' && PAIRING_STEPS.has(step),
    errorMessage: rowError === null ? null : INCOMPATIBILITY_MESSAGES[rowError],
    showsBroadcastHint: target === 'hr' && rowError !== null && HR_BROADCAST_HINT_ERRORS.has(rowError),
  };
}
