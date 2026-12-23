// HealthKit write grants as the app reads them (`HKAuthorizationStatus` raw values),
// and the one label table that both the per-ride export check and the integration
// status use, so the two can never disagree about a type's name.

export const HEALTHKIT_NOT_DETERMINED = 0;
export const HEALTHKIT_SHARING_DENIED = 1;

/** Native write status per HealthKit type identifier. */
export type WriteStatuses = Readonly<Record<string, number>>;

export const WRITE_TYPE_LABELS = {
  HKWorkoutTypeIdentifier: 'Workouts',
  HKQuantityTypeIdentifierActiveEnergyBurned: 'Active Energy',
  HKQuantityTypeIdentifierBasalEnergyBurned: 'Resting Energy',
  HKQuantityTypeIdentifierDistanceCycling: 'Cycling Distance',
  HKQuantityTypeIdentifierHeartRate: 'Heart Rate',
  HKQuantityTypeIdentifierCyclingPower: 'Cycling Power',
  HKQuantityTypeIdentifierCyclingCadence: 'Cycling Cadence',
  HKQuantityTypeIdentifierCyclingSpeed: 'Cycling Speed',
} as const;

export type WriteTypeIdentifier = keyof typeof WRITE_TYPE_LABELS;

/**
 * Types every ride saves, so a missing grant for one of them is worth flagging before
 * the ride. Heart Rate counts only when the rider has a heart-rate source. The others
 * stay optional: export checks only the types a ride actually carries.
 */
export function coreWriteTypes({ heartRate }: { readonly heartRate: boolean }): WriteTypeIdentifier[] {
  const types: WriteTypeIdentifier[] = ['HKWorkoutTypeIdentifier', 'HKQuantityTypeIdentifierActiveEnergyBurned'];
  if (heartRate) {
    types.push('HKQuantityTypeIdentifierHeartRate');
  }
  return types;
}

export type WriteAccess =
  | { readonly kind: 'granted' }
  | { readonly kind: 'unknown' }
  | { readonly kind: 'needsRequest' | 'denied'; readonly labels: readonly string[] };

/**
 * Folds the native statuses for `required` into one state. A denial wins over an
 * undecided type: asking again cannot fix it. A failed read is `unknown`, never a
 * denial, and a type missing from the read is not treated as denied either.
 */
export function deriveWriteAccess(
  statuses: WriteStatuses | null,
  required: readonly WriteTypeIdentifier[],
): WriteAccess {
  if (!statuses) {
    return { kind: 'unknown' };
  }
  const labelsWith = (status: number) =>
    required.filter((identifier) => statuses[identifier] === status).map((identifier) => WRITE_TYPE_LABELS[identifier]);
  const denied = labelsWith(HEALTHKIT_SHARING_DENIED);
  if (denied.length > 0) {
    return { kind: 'denied', labels: denied };
  }
  const pending = labelsWith(HEALTHKIT_NOT_DETERMINED);
  if (pending.length > 0) {
    return { kind: 'needsRequest', labels: pending };
  }
  return { kind: 'granted' };
}

/**
 * How to turn a denied write back on. iOS never shows the permission sheet again for a
 * denied type, so the rider has to go to the Health app. iOS 26 can hide a denied type
 * from the write list; Change Access resets it, and the next request shows the sheet.
 */
export function writeAccessRecoveryMessage(labels: readonly string[]): string {
  const them = labels.length === 1 ? 'it' : 'them';
  const list = labels.join(', ');
  return (
    `Omni Bike can't save ${list} to Apple Health. ` +
    `In the Health app, tap your profile, then Apps → Omni Bike, and turn ${them} on under write access. ` +
    `If ${labels.length === 1 ? "it isn't" : "they aren't"} listed, tap Change Access there, ` +
    `then reopen Omni Bike and allow ${them}.`
  );
}

export type AppleHealthIntegrationStatus = 'notConnected' | 'connected' | 'accessNeeded';

export interface AppleHealthIntegration {
  readonly status: AppleHealthIntegrationStatus;
  /** One line on what the rider can do; null when nothing is needed. */
  readonly hint: string | null;
}

/**
 * The integration as the rider sees it. The persisted flag decides whether Apple Health
 * is connected at all; the write grants only refine a connected integration, and an
 * unreadable status keeps it "connected" rather than raising a false alarm.
 */
export function deriveAppleHealthIntegration(connected: boolean, access: WriteAccess): AppleHealthIntegration {
  if (!connected) {
    return { status: 'notConnected', hint: null };
  }
  switch (access.kind) {
    case 'granted':
    case 'unknown':
      return { status: 'connected', hint: null };
    case 'needsRequest':
      return { status: 'accessNeeded', hint: `Tap to allow ${access.labels.join(', ')}` };
    case 'denied':
      return { status: 'accessNeeded', hint: `Turn on ${access.labels.join(', ')} in Health` };
  }
}
