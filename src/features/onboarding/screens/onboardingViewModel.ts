import type { DeviceStatus, DeviceStatusTone } from '../../../types/deviceStatus';
import type { HrSource } from '../../../services/hr/hrSource';
import { gearSelectionLabel } from '../../../ui/gearSelectionLabel';
import type { ProfileAccuracy } from '../../settings/screens/userProfileViewModel';

export type OnboardingRowId = 'bike' | 'hr' | 'health' | 'profile';

export interface OnboardingSection {
  readonly title: 'Ride' | 'Calories & history';
  readonly rows: readonly OnboardingRowId[];
}

/** Which rows and sections the checklist shows on this platform. */
export function deriveOnboardingRows(caps: {
  readonly watchSupported: boolean;
  readonly appleHealthSupported: boolean;
}): OnboardingSection[] {
  const calories: OnboardingRowId[] = caps.appleHealthSupported ? ['health', 'profile'] : ['profile'];
  return [
    { title: 'Ride', rows: ['bike', 'hr'] },
    { title: 'Calories & history', rows: calories },
  ];
}

export interface OnboardingRowInputs {
  readonly savedBikeName: string | null;
  readonly bikeStatus: DeviceStatus; // bleDeviceStatus for the bike
  readonly effectiveHrSource: HrSource | null; // useWatchHrControls().effectivePrimary
  readonly watchStatus: DeviceStatus; // hrSourceIdleReadiness({ source: 'watch', ... })
  readonly savedStrapName: string | null;
  readonly strapStatus: DeviceStatus; // bleDeviceStatus for the strap
  readonly appleHealthConnected: boolean;
  readonly profileAccuracy: ProfileAccuracy; // deriveProfileView(profile, now).accuracy
}

export type OnboardingRowIcon = 'bike' | 'watch' | 'heart' | 'fitness' | 'person';

export type OnboardingPill =
  | { readonly kind: 'device'; readonly status: DeviceStatus }
  | { readonly kind: 'tone'; readonly tone: DeviceStatusTone; readonly label: string };

export interface OnboardingRowView {
  readonly id: OnboardingRowId;
  readonly icon: OnboardingRowIcon;
  readonly name: string;
  readonly kind: string;
  readonly pill: OnboardingPill;
  readonly ready: boolean;
}

function bikeRow(i: OnboardingRowInputs): OnboardingRowView {
  if (i.savedBikeName) {
    return {
      id: 'bike',
      icon: 'bike',
      name: i.savedBikeName,
      kind: 'Smart Bike',
      pill: { kind: 'device', status: i.bikeStatus },
      ready: true,
    };
  }
  return {
    id: 'bike',
    icon: 'bike',
    name: 'Smart Bike',
    kind: 'Live power, speed and cadence',
    pill: { kind: 'device', status: i.bikeStatus },
    ready: false,
  };
}

function hrRow(i: OnboardingRowInputs): OnboardingRowView {
  const selected = gearSelectionLabel('Heart rate', true);
  if (i.effectiveHrSource === 'bluetooth' && i.savedStrapName) {
    return {
      id: 'hr',
      icon: 'heart',
      name: i.savedStrapName,
      kind: selected,
      pill: { kind: 'device', status: i.strapStatus },
      ready: true,
    };
  }
  if (i.effectiveHrSource === 'watch' && i.watchStatus !== 'unavailable') {
    return {
      id: 'hr',
      icon: 'watch',
      name: 'Apple Watch',
      kind: selected,
      pill: { kind: 'device', status: i.watchStatus },
      ready: true,
    };
  }
  return {
    id: 'hr',
    icon: 'heart',
    name: 'Heart rate',
    kind: i.effectiveHrSource === 'watch' ? 'Apple Watch or Bluetooth sensor' : 'Bluetooth sensor',
    pill: { kind: 'device', status: 'notSetUp' },
    ready: false,
  };
}

function healthRow(i: OnboardingRowInputs): OnboardingRowView {
  return {
    id: 'health',
    icon: 'fitness',
    name: 'Apple Health',
    kind: i.appleHealthConnected ? 'Rides are saved as workouts' : 'Save rides as workouts',
    pill: i.appleHealthConnected
      ? { kind: 'tone', tone: 'good', label: 'Connected' }
      : { kind: 'tone', tone: 'inactive', label: 'Not connected' },
    ready: i.appleHealthConnected,
  };
}

function profileRow(i: OnboardingRowInputs): OnboardingRowView {
  const { label, tone, caption } = i.profileAccuracy;
  return {
    id: 'profile',
    icon: 'person',
    name: 'Body profile',
    kind: caption,
    pill: { kind: 'tone', tone, label },
    ready: tone !== 'inactive',
  };
}

export function deriveOnboardingRow(id: OnboardingRowId, inputs: OnboardingRowInputs): OnboardingRowView {
  switch (id) {
    case 'bike':
      return bikeRow(inputs);
    case 'hr':
      return hrRow(inputs);
    case 'health':
      return healthRow(inputs);
    case 'profile':
      return profileRow(inputs);
  }
}

export function countReady(rows: readonly OnboardingRowView[]): { readonly ready: number; readonly total: number } {
  return { ready: rows.filter((r) => r.ready).length, total: rows.length };
}
