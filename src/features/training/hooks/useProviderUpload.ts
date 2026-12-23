import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { getProviderUpload } from '../../../services/db/providerUploadRepository';
import {
  APPLE_HEALTH_PROVIDER_ID,
  PROVIDER_NAMES,
  STRAVA_PROVIDER_ID,
  type KnownProviderId,
} from '../../../services/export/providerIds';
import {
  acknowledgeInterruptedUpload,
  resendInterruptedUpload,
  uploadSessionToProvider,
} from '../../../services/export/uploadOrchestrator';
import { useAppleHealthConnectionStore } from '../../../store/appleHealthConnectionStore';
import { useStravaConnectionStore } from '../../../store/stravaConnectionStore';
import type { PersistedProviderUpload } from '../../../types/sessionPersistence';

const SETTINGS_ROUTE = '/(tabs)/settings';

/** Where a ride can be sent, and how the app words it. */
interface UploadDestination {
  readonly providerId: KnownProviderId;
  readonly isConnected: () => boolean;
  readonly connectPrompt: string;
  readonly doneTitle: string;
  /** Completes "This workout was ...". */
  readonly doneVerb: 'uploaded to' | 'saved to';
}

export const STRAVA_DESTINATION: UploadDestination = {
  providerId: STRAVA_PROVIDER_ID,
  isConnected: () => useStravaConnectionStore.getState().connected,
  connectPrompt: 'Connect your Strava account in Settings to upload workouts.',
  doneTitle: 'Upload Complete',
  doneVerb: 'uploaded to',
};

export const APPLE_HEALTH_DESTINATION: UploadDestination = {
  providerId: APPLE_HEALTH_PROVIDER_ID,
  isConnected: () => useAppleHealthConnectionStore.getState().connected,
  connectPrompt: 'Connect Apple Health in Settings to save workouts there.',
  doneTitle: 'Saved to Apple Health',
  doneVerb: 'saved to',
};

export interface ProviderUploadControls {
  readonly upload: PersistedProviderUpload | null;
  readonly isUploading: boolean;
  /** Reads the stored upload again. */
  readonly refresh: () => PersistedProviderUpload | null;
  /** The row's action: sends the ride, or checks on an attempt stored as `uploading`. */
  readonly send: () => void | Promise<void>;
}

/** One provider's upload of one ride: the stored state, and sending it with every outcome told to the rider. */
export function useProviderUpload(sessionId: string, destination: UploadDestination): ProviderUploadControls {
  const router = useRouter();
  const [upload, setUpload] = useState<PersistedProviderUpload | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const { providerId, isConnected, connectPrompt, doneTitle, doneVerb } = destination;
  const providerName = PROVIDER_NAMES[providerId];

  const refresh = useCallback(() => {
    const stored = getProviderUpload(sessionId, providerId);
    setUpload(stored);
    return stored;
  }, [sessionId, providerId]);

  const resend = async () => {
    const outcome = await resendInterruptedUpload(sessionId, providerId);
    refresh();

    if (!outcome.success) {
      Alert.alert('Upload Failed', outcome.errorMessage ?? `This workout could not be uploaded to ${providerName}.`);
      return;
    }

    // Settled while the prompt was open (stacked prompts), so nothing was sent.
    if (outcome.alreadyUploaded) {
      Alert.alert(
        'Already Uploaded',
        `This workout was already marked as uploaded to ${providerName}, so nothing was sent again.`,
      );
      return;
    }

    Alert.alert('Upload Complete', `This workout was uploaded to ${providerName}.`);
  };

  const acknowledge = () => {
    const acknowledgement = acknowledgeInterruptedUpload(sessionId, providerId);
    refresh();
    // The answer can arrive after the attempt moved on (a resend already in
    // flight, say). Saying so beats a button that silently does nothing.
    if (!acknowledgement.success) {
      Alert.alert('Upload Not Updated', acknowledgement.errorMessage ?? 'This answer could not be recorded.');
    }
  };

  // The app cannot tell whether the provider already accepted a ride whose upload
  // was interrupted, and neither resending nor giving up is safe to decide on the
  // user's behalf. So the choice is theirs, with the provider named but never its
  // error text: the orchestrator hands over a provider-agnostic notice.
  const promptInterruptionDecision = (notice: string) => {
    Alert.alert('Upload Interrupted', `${notice} Open ${providerName} to check before uploading again.`, [
      { text: 'Not Now', style: 'cancel' },
      { text: 'Already There', onPress: acknowledge },
      { text: 'Upload Again', onPress: () => void resend() },
    ]);
  };

  const sendRide = async () => {
    if (!isConnected()) {
      Alert.alert(`${providerName} Not Connected`, connectPrompt, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Go to Settings', onPress: () => router.push(SETTINGS_ROUTE) },
      ]);
      return;
    }

    const failureMessage = `This workout could not be ${doneVerb} ${providerName}.`;
    setIsUploading(true);

    try {
      const outcome = await uploadSessionToProvider(sessionId, providerId);
      refresh();

      if (outcome.needsInterruptionDecision) {
        promptInterruptionDecision(outcome.errorMessage ?? `The last ${providerName} upload was interrupted.`);
        return;
      }

      if (!outcome.success) {
        Alert.alert('Upload Failed', outcome.errorMessage ?? failureMessage);
        return;
      }

      const doneMessage = `This workout was ${doneVerb} ${providerName}.`;
      Alert.alert(doneTitle, outcome.warningMessage ? `${doneMessage} ${outcome.warningMessage}` : doneMessage);
    } catch (error: unknown) {
      console.error(`[useProviderUpload] Failed to send the ride to ${providerName}:`, error);
      refresh();
      Alert.alert('Upload Failed', error instanceof Error ? error.message : failureMessage);
    } finally {
      setIsUploading(false);
    }
  };

  // `Check` on a row stored as `uploading`: read the row again first. If the attempt has since
  // settled (uploaded, failed, interrupted), only show that, so a failed attempt is never
  // resent without an explicit Retry; an attempt still marked `uploading` goes to the
  // orchestrator, which reports it in progress or turns an orphan into `interrupted`.
  const checkStoredUpload = () => {
    if (refresh()?.uploadState === 'uploading') {
      void sendRide();
    }
  };

  return {
    upload,
    isUploading,
    refresh,
    send: upload?.uploadState === 'uploading' ? checkStoredUpload : sendRide,
  };
}
