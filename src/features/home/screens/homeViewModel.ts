import type { DeviceStatus } from '../../../types/deviceStatus';
import { TrainingPhase, isRideInProgress } from '../../../types/training';

const TRAINING_ROUTE = '/training';
const GEAR_SETUP_ROUTE = '/gear-setup';

interface RideHeroInput {
  readonly phase: TrainingPhase;
  readonly hasSavedBike: boolean;
  readonly bikeConnected: boolean;
  readonly reconnecting: boolean;
  readonly bikeName: string | null;
  readonly startWaitsInTraining: boolean;
}

interface RideHeroModel {
  readonly variant: 'primary' | 'setup';
  readonly title: string;
  readonly note: string | null;
  readonly disabled: boolean;
  readonly route: string | null;
}

export function deriveRideHero(input: RideHeroInput): RideHeroModel {
  const { phase, hasSavedBike, bikeConnected, reconnecting, bikeName, startWaitsInTraining } = input;
  const note = startWaitsInTraining ? 'Open Training to start the ride.' : null;

  if (isRideInProgress(phase)) {
    return {
      variant: 'primary',
      title: 'Resume Ride',
      note,
      disabled: false,
      route: TRAINING_ROUTE,
    };
  }

  // TrainingPhase.Finished falls through to the Start/Setup logic below, so Home
  // shows the ordinary Start hero for it. That is right in the common case, where
  // Finished is transient: a successful `finishAndDisconnect()` tears the ride
  // down and resets the phase to Idle before Home is looked at again.
  //
  // It is NOT always transient. When the ride's durable write fails (audit A02)
  // the phase stays Finished for as long as the unsaved ride sits in memory, and
  // Home then offers an enabled "Start Ride" over a ride that is not on disk.
  // Nothing is lost by that: the hero only routes to /training, where the recovery
  // notice offers Retry Save or Discard Ride, and `startSession()` self-guards on
  // `phase !== Idle` so the tap cannot overwrite the unsaved ride. A dedicated Home
  // state for that window is a known follow-up; read `useSessionPersistenceStore`
  // (status `unsaved`) if you add one.

  if (!hasSavedBike) {
    return {
      variant: 'setup',
      title: 'Set up your Smart Bike',
      note,
      disabled: false,
      route: GEAR_SETUP_ROUTE,
    };
  }

  if (!bikeConnected) {
    return {
      variant: 'primary',
      title: 'Start Ride',
      note: reconnecting ? `Reconnecting ${bikeName ?? 'your bike'}…` : `${bikeName ?? 'Your bike'} not connected`,
      disabled: true,
      route: null,
    };
  }

  return {
    variant: 'primary',
    title: 'Start Ride',
    note,
    disabled: false,
    route: TRAINING_ROUTE,
  };
}

interface HeaderInput {
  readonly hasSavedBike: boolean;
  readonly bikeConnected: boolean;
}

interface HeaderModel {
  readonly greeting: string;
  readonly subline: string;
}

export function deriveHeader({ hasSavedBike, bikeConnected }: HeaderInput): HeaderModel {
  if (!hasSavedBike) {
    return { greeting: "Let's get set up", subline: 'Pair your Smart Bike to start your first ride.' };
  }
  if (bikeConnected) {
    return { greeting: 'Ready to ride?', subline: 'Your gear is linked and ready.' };
  }
  return { greeting: 'Ready to ride?', subline: 'Reconnecting your saved gear…' };
}

interface HrChipInput {
  /** The source the next ride reads heart rate from, as `useWatchHrControls` resolves it. */
  readonly effectivePrimary: 'watch' | 'bluetooth' | null;
  readonly savedHrName: string | null;
  readonly bluetoothStatus: DeviceStatus;
  readonly watchStatus: DeviceStatus;
}

interface HrChipModel {
  readonly source: 'watch' | 'bluetooth' | 'none';
  readonly icon: 'watch-outline' | 'heart-outline';
  readonly name: string;
  readonly status: DeviceStatus;
  readonly muted: boolean;
}

/**
 * Home shows one heart-rate chip: the source the next ride will use. The other source
 * stays in Settings, where the rider picks between them.
 */
export function deriveHrChip({
  effectivePrimary,
  savedHrName,
  bluetoothStatus,
  watchStatus,
}: HrChipInput): HrChipModel {
  if (effectivePrimary === 'watch') {
    return { source: 'watch', icon: 'watch-outline', name: 'Apple Watch', status: watchStatus, muted: false };
  }
  if (effectivePrimary === 'bluetooth' && savedHrName !== null) {
    return { source: 'bluetooth', icon: 'heart-outline', name: savedHrName, status: bluetoothStatus, muted: false };
  }
  return { source: 'none', icon: 'heart-outline', name: 'No sensor yet', status: 'notSetUp', muted: true };
}

export function deriveHomePanels(input: {
  phase: TrainingPhase;
  hasSavedBike: boolean;
  isGearLoaded: boolean;
  hasGearReadFailed: boolean;
  hasLatestRide: boolean | undefined;
  weekRideCount: number | undefined;
  hasInterruptedRide: boolean;
  hasPendingStart: boolean;
}) {
  const hasEmptyHistory = input.hasLatestRide === false && input.weekRideCount === 0;
  const showPreview =
    input.phase === TrainingPhase.Idle &&
    !input.hasSavedBike &&
    input.isGearLoaded &&
    !input.hasGearReadFailed &&
    hasEmptyHistory &&
    !input.hasInterruptedRide &&
    !input.hasPendingStart;
  const showEmptyPanels = input.isGearLoaded && hasEmptyHistory && !showPreview;
  return {
    showPreview,
    showWeek:
      showEmptyPanels ||
      (input.weekRideCount !== undefined && (input.weekRideCount > 0 || input.hasLatestRide === true)),
    showLatest: showEmptyPanels || input.hasLatestRide === true,
  };
}
