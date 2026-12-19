import { GlassScreenHeader } from '../../../ui/components/GlassScreenHeader';
import { useRouter } from 'expo-router';
import { useMemo, useState, useEffect, useRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../ui/components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { featureFlags } from '../../../config/featureFlags';
import { ActionButton } from '../../../ui/components/ActionButton';
import { noir, noirLayout, noirSurface } from '../../../ui/theme';
import { loadProfileFromAppleHealth } from '../../../services/health/appleHealthAdapter';
import { loadProfileFromStrava } from '../../../services/strava/stravaProfileService';
import { useAppleHealthConnectionStore } from '../../../store/appleHealthConnectionStore';
import { useStravaConnectionStore } from '../../../store/stravaConnectionStore';
import { useUserProfileStore } from '../../../store/userProfileStore';
import type { BiologicalSex, ProfileFieldSource } from '../../../types/userProfile';
import { AthleteHeroCard } from '../components/AthleteHeroCard';
import { deriveProfileView } from './userProfileViewModel';
import { isAppleHealthSupported } from '../../../services/health/isAppleHealthSupported';

const SOURCE_LABELS: Record<ProfileFieldSource, string> = {
  'apple-health': 'Apple Health',
  strava: 'Strava',
  manual: 'Manual',
};

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function formatSourceBadge(source: ProfileFieldSource | undefined): string | null {
  if (!source) return null;
  return SOURCE_LABELS[source];
}

function parseFiniteNumber(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function parseDateInput(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;
  if (!ISO_DATE_PATTERN.test(trimmed)) return null;
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  return trimmed;
}

interface FieldRowProps {
  readonly label: string;
  readonly source: ProfileFieldSource | undefined;
  readonly children: React.ReactNode;
  readonly canClear: boolean;
  readonly onClear: () => void;
}

function FieldRow({ label, source, children, canClear, onClear }: FieldRowProps) {
  const sourceBadge = formatSourceBadge(source);
  return (
    <View style={styles.fieldRow}>
      <View style={styles.fieldHeader}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {sourceBadge ? (
          <View style={styles.sourceBadge}>
            <Text style={styles.sourceBadgeText}>{sourceBadge}</Text>
          </View>
        ) : null}
      </View>
      {children}
      {canClear ? (
        <ActionButton
          scheme="noir"
          variant="danger"
          size="sm"
          label="Clear"
          accessibilityLabel={`Clear ${label}`}
          onPress={onClear}
        />
      ) : null}
    </View>
  );
}

interface SexSegmentProps {
  readonly value: BiologicalSex | null;
  readonly onChange: (value: BiologicalSex) => void;
}

function SexSegment({ value, onChange }: SexSegmentProps) {
  return (
    <View style={styles.segmentedControl} accessibilityRole="radiogroup">
      {(['male', 'female'] as const).map((option) => {
        const selected = value === option;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={option === 'male' ? 'Male' : 'Female'}
            accessibilityState={{ selected }}
            onPress={() => onChange(option)}
            style={({ pressed }) => [
              styles.segment,
              selected ? styles.segmentSelected : null,
              pressed && !selected ? styles.segmentPressed : null,
            ]}>
            <Text style={[styles.segmentLabel, selected ? styles.segmentLabelSelected : null]}>
              {option === 'male' ? 'Male' : 'Female'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

interface NumericFieldProps {
  readonly label: string;
  readonly value: number | null;
  readonly suffix: string;
  readonly placeholder: string;
  readonly onCommit: (value: number | null) => void;
}

function NumericField({ label, value, suffix, placeholder, onCommit }: NumericFieldProps) {
  const [draft, setDraft] = useState<string>(value === null ? '' : String(value));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(value === null ? '' : String(value));
    // A committed change (Clear, Clear All, or a provider sync) supersedes any
    // pending validation error on the now-updated field.
    setError(null);
  }, [value]);

  const handleChange = (next: string) => {
    if (error) setError(null);
    setDraft(next);
  };

  const handleBlur = () => {
    const parsed = parseFiniteNumber(draft);
    // Blur never clears the field — only the explicit Clear button does. Empty or
    // invalid drafts revert to the last committed value so a stray tap mid-edit can't
    // wipe a saved number; a non-empty *invalid* entry also surfaces a hint so the user
    // knows their input was rejected rather than silently dropped.
    if (parsed === null) {
      if (draft.trim().length > 0) setError(`Enter a valid ${label.toLowerCase()} in ${suffix}.`);
      setDraft(value === null ? '' : String(value));
      return;
    }
    setError(null);
    setDraft(String(parsed));
    if (parsed === value) return;
    onCommit(parsed);
  };

  return (
    <View>
      <View style={[styles.inputRow, error ? styles.inputRowError : null]}>
        <TextInput
          value={draft}
          onChangeText={handleChange}
          onBlur={handleBlur}
          keyboardType="decimal-pad"
          placeholder={placeholder}
          placeholderTextColor={noir.ink3}
          accessibilityLabel={label}
          style={styles.input}
        />
        <Text style={styles.inputSuffix}>{suffix}</Text>
      </View>
      {error ? (
        <Text style={styles.fieldError} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

interface DateFieldProps {
  readonly label: string;
  readonly value: string | null;
  readonly onCommit: (value: string | null) => void;
}

function DateField({ label, value, onCommit }: DateFieldProps) {
  const [draft, setDraft] = useState<string>(value ?? '');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(value ?? '');
    // A committed change (Clear, Clear All, or a provider sync) supersedes any
    // pending validation error on the now-updated field.
    setError(null);
  }, [value]);

  const handleChange = (next: string) => {
    if (error) setError(null);
    setDraft(next);
  };

  const handleBlur = () => {
    const parsed = parseDateInput(draft);
    // Blur never clears the field — only the explicit Clear button does. An empty or
    // partially-typed date reverts to the last committed value so a stray tap mid-edit
    // can't silently wipe a saved DOB; a non-empty *invalid* entry surfaces a hint.
    if (parsed === null) {
      if (draft.trim().length > 0) setError('Use the date format yyyy-mm-dd.');
      setDraft(value ?? '');
      return;
    }
    setError(null);
    setDraft(parsed);
    if (parsed === value) return;
    onCommit(parsed);
  };

  return (
    <View>
      <View style={[styles.inputRow, error ? styles.inputRowError : null]}>
        <TextInput
          value={draft}
          onChangeText={handleChange}
          onBlur={handleBlur}
          keyboardType="numbers-and-punctuation"
          placeholder="yyyy-mm-dd"
          placeholderTextColor={noir.ink3}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={label}
          style={styles.input}
        />
      </View>
      {error ? (
        <Text style={styles.fieldError} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const PROFILE_SYNC_LOADERS = {
  'apple-health': loadProfileFromAppleHealth,
  strava: loadProfileFromStrava,
};
type SyncSource = keyof typeof PROFILE_SYNC_LOADERS;

type SyncStatus =
  | { kind: 'idle' }
  | { kind: 'syncing'; source: SyncSource }
  | { kind: 'success'; source: SyncSource; fieldCount: number }
  | { kind: 'error'; source: SyncSource; message: string };

function ProviderSyncFeedback({
  status,
  reserveSpace,
}: {
  readonly status: SyncStatus;
  readonly reserveSpace: boolean;
}) {
  if (status.kind === 'idle') return reserveSpace ? <View style={styles.syncFeedbackSpace} /> : null;

  const label = SOURCE_LABELS[status.source];
  if (status.kind === 'syncing') {
    return <Text accessibilityLiveRegion="polite" style={styles.helperText}>{`Syncing from ${label}…`}</Text>;
  }
  if (status.kind === 'error') {
    return (
      <Text
        accessibilityLiveRegion="polite"
        style={styles.syncErrorText}>{`${label} sync failed: ${status.message}`}</Text>
    );
  }

  return (
    <Text accessibilityLiveRegion="polite" style={styles.syncSuccessText}>
      {status.fieldCount > 0
        ? `Updated ${status.fieldCount} field${status.fieldCount === 1 ? '' : 's'} from ${label}.`
        : `${label} returned no profile data.`}
    </Text>
  );
}

export function UserProfileScreen() {
  const router = useRouter();
  const profile = useUserProfileStore((s) => s.profile);
  const setManual = useUserProfileStore((s) => s.setManual);
  const applyProviderSync = useUserProfileStore((s) => s.applyProviderSync);
  const appleHealthConnected = useAppleHealthConnectionStore((s) => s.connected);
  const stravaConnected = useStravaConnectionStore((s) => s.connected);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ kind: 'idle' });
  const appleHealthSupported = isAppleHealthSupported();
  const stravaEnabled = featureFlags.stravaIntegration;
  const syncInFlight = useRef(false);
  const syncingSource = syncStatus.kind === 'syncing' ? syncStatus.source : null;
  const canSyncAppleHealth = appleHealthSupported && appleHealthConnected;
  const canSyncStrava = stravaEnabled && stravaConnected;
  const canSyncProfile = canSyncAppleHealth || canSyncStrava;
  const availableProviders = [
    appleHealthSupported && SOURCE_LABELS['apple-health'],
    stravaEnabled && SOURCE_LABELS.strava,
  ]
    .filter(Boolean)
    .join(' or ');
  const setupHelp = availableProviders
    ? `Connect ${availableProviders} in Settings to sync your profile, or fill in the fields below manually.`
    : 'Fill in the fields below manually.';

  const isEmpty = useMemo(
    () =>
      profile.sex === null && profile.dateOfBirth === null && profile.weightKg === null && profile.heightCm === null,
    [profile.sex, profile.dateOfBirth, profile.weightKg, profile.heightCm],
  );
  const handleSync = async (source: SyncSource) => {
    const canSync = source === 'apple-health' ? canSyncAppleHealth : canSyncStrava;
    if (!canSync || syncInFlight.current) return;

    syncInFlight.current = true;
    setSyncStatus({ kind: 'syncing', source });
    try {
      const partial = await PROFILE_SYNC_LOADERS[source]();
      await applyProviderSync(source, partial);
      setSyncStatus({
        kind: 'success',
        source,
        fieldCount: Object.keys(partial).length,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : `${SOURCE_LABELS[source]} sync failed.`;
      setSyncStatus({ kind: 'error', source, message });
    } finally {
      syncInFlight.current = false;
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <GlassScreenHeader title="User Profile" onBack={() => router.back()} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag">
          <Text style={styles.intro}>Used for accurate calorie estimation when training without an Apple Watch.</Text>

          <AthleteHeroCard vm={deriveProfileView(profile, Date.now())} />

          <Text style={styles.sectionLabel}>Sync from a provider</Text>
          <View style={styles.card}>
            {canSyncProfile ? (
              <Text style={styles.helperText}>
                Tap a provider to overwrite your profile fields with the latest values. Fields the provider doesn&apos;t
                return are left untouched.
              </Text>
            ) : (
              <Text style={styles.helperText}>{setupHelp}</Text>
            )}
            <View style={styles.syncButtonRow}>
              {appleHealthSupported ? (
                <ActionButton
                  label="Sync from Apple Health"
                  scheme="noir"
                  variant="secondary"
                  disabled={!canSyncAppleHealth || syncingSource === 'strava'}
                  busy={syncingSource === 'apple-health'}
                  onPress={() => handleSync('apple-health')}
                />
              ) : null}
              <ActionButton
                label="Sync from Strava"
                scheme="noir"
                variant={stravaEnabled ? 'secondary' : 'ghost'}
                disabled={!canSyncStrava || syncingSource === 'apple-health'}
                busy={syncingSource === 'strava'}
                accessibilityHint={stravaEnabled ? undefined : 'Strava is currently unavailable.'}
                onPress={() => handleSync('strava')}
              />
            </View>
            <ProviderSyncFeedback status={syncStatus} reserveSpace={canSyncProfile} />
          </View>

          <Text style={styles.sectionLabel}>Personal</Text>
          <View style={styles.card}>
            <FieldRow
              label="Sex"
              source={profile.sources.sex}
              canClear={profile.sex !== null}
              onClear={() => void setManual('sex', null)}>
              <SexSegment value={profile.sex} onChange={(value) => void setManual('sex', value)} />
            </FieldRow>

            <View style={styles.divider} />

            <FieldRow
              label="Date of Birth"
              source={profile.sources.dateOfBirth}
              canClear={profile.dateOfBirth !== null}
              onClear={() => void setManual('dateOfBirth', null)}>
              <DateField
                label="Date of Birth"
                value={profile.dateOfBirth}
                onCommit={(value) => void setManual('dateOfBirth', value)}
              />
            </FieldRow>

            <View style={styles.divider} />

            <FieldRow
              label="Weight"
              source={profile.sources.weightKg}
              canClear={profile.weightKg !== null}
              onClear={() => void setManual('weightKg', null)}>
              <NumericField
                label="Weight"
                value={profile.weightKg}
                suffix="kg"
                placeholder="e.g. 75"
                onCommit={(value) => void setManual('weightKg', value)}
              />
            </FieldRow>

            <View style={styles.divider} />

            <FieldRow
              label="Height"
              source={profile.sources.heightCm}
              canClear={profile.heightCm !== null}
              onClear={() => void setManual('heightCm', null)}>
              <NumericField
                label="Height"
                value={profile.heightCm}
                suffix="cm"
                placeholder="e.g. 178"
                onCommit={(value) => void setManual('heightCm', value)}
              />
            </FieldRow>
          </View>

          <Text style={styles.sectionLabel}>How this is used</Text>
          <View style={styles.card}>
            <Text style={styles.helperText}>
              With a Bluetooth heart-rate strap and no Apple Watch, the app uses Sex, Date of Birth, and Weight to
              compute calories from your heart rate (the Keytel formula) — meaningfully more accurate than power-based
              estimation. Height enables the Mifflin–St Jeor basal fallback for the Apple Health Resting calorie figure.
            </Text>
            <Text style={styles.helperText}>
              Manual edits stay until you tap Clear or trigger a Sync from a provider — providers always win when you
              ask for them, but they only overwrite fields they actually return.
            </Text>
            {isEmpty ? null : (
              <ActionButton
                label="Clear All Fields"
                scheme="noir"
                variant="danger"
                onPress={async () => {
                  await setManual('sex', null);
                  await setManual('dateOfBirth', null);
                  await setManual('weightKg', null);
                  await setManual('heightCm', null);
                }}
              />
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  flex: { flex: 1 },
  content: { paddingHorizontal: 22, paddingTop: 6, paddingBottom: 32 },
  intro: {
    color: noir.ink2,
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: 16,
    marginHorizontal: 4,
  },
  sectionLabel: {
    color: noir.ink,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 18,
    marginBottom: 10,
    marginLeft: 4,
  },
  card: {
    ...noirSurface.panel,
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 14,
  },
  fieldRow: {
    gap: 8,
  },
  fieldHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fieldLabel: {
    color: noir.ink3,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sourceBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(86,99,255,0.14)',
  },
  sourceBadgeText: {
    color: noir.indigoText,
    fontSize: 11,
    fontWeight: '700',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    ...noirSurface.outline,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inputRowError: {
    borderColor: noir.danger,
  },
  fieldError: {
    color: noir.dangerSoft,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
    marginLeft: 2,
  },
  input: {
    flex: 1,
    color: noir.ink,
    fontSize: 16,
    fontWeight: '600',
  },
  inputSuffix: {
    color: noir.ink3,
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },
  segmentedControl: {
    flexDirection: 'row',
    ...noirSurface.outline,
    borderRadius: noirLayout.pillRadius,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: noirLayout.controlSize,
    paddingVertical: 10,
    borderRadius: noirLayout.pillRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentSelected: {
    ...noirSurface.selected,
    borderWidth: 1,
  },
  segmentPressed: {
    opacity: 0.7,
  },
  segmentLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: noir.ink2,
  },
  segmentLabelSelected: {
    color: noir.ink,
  },
  divider: {
    height: 1,
    backgroundColor: noir.hairline,
  },
  helperText: {
    color: noir.ink2,
    fontSize: 13,
    lineHeight: 20,
  },
  syncButtonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  syncFeedbackSpace: { minHeight: 20 },
  syncSuccessText: {
    color: noir.mintSoft,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 20,
  },
  syncErrorText: {
    color: noir.dangerSoft,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 20,
  },
});
