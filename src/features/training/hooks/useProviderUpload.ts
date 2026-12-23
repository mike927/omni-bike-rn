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

interface UploadDestination {
  readonly providerId: KnownProviderId;
  readonly isConnected: () => boolean;
  readonly connectPrompt: string;
  readonly doneTitle: string;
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
  readonly refresh: () => PersistedProviderUpload | null;
  readonly send: () => void | Promise<void>;
}

// `Check` only looks an upload up, so an error behind it is not a failed upload.
type FailureTitle = 'Upload Failed' | 'Upload Not Checked';

function appendWarning(message: string, warningMessage: string | undefined): string {
  return warningMessage ? `${message} ${warningMessage}` : message;
}

function describeFailure(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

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

  // A failed read of the row must neither hide nor replace what the rider is told about the step before it.
  const readUploadBack = () => {
    try {
      refresh();
    } catch (error: unknown) {
      console.error(`[useProviderUpload] Failed to read the ${providerName} upload back:`, error);
    }
  };

  const acknowledge = () => {
    const failureMessage = 'This answer could not be recorded.';

    try {
      const acknowledgement = acknowledgeInterruptedUpload(sessionId, providerId);
      // The answer can arrive after the attempt moved on (a resend already in
      // flight, say). Saying so beats a button that silently does nothing.
      if (!acknowledgement.success) {
        Alert.alert('Upload Not Updated', acknowledgement.errorMessage ?? failureMessage);
      }
    } catch (error: unknown) {
      console.error(`[useProviderUpload] Failed to record the answer about ${providerName}:`, error);
      const reason = describeFailure(error, failureMessage);
      Alert.alert('Upload Not Updated', reason);
    }

    readUploadBack();
  };

  // The app cannot tell whether the provider already accepted a ride whose upload
  // was interrupted, and neither resending nor giving up is safe to decide on the
  // user's behalf. So the choice is theirs, with the provider named but never its
  // error text: the orchestrator hands over a provider-agnostic notice.
  const promptInterruptionDecision = (notice: string) => {
    Alert.alert('Upload Interrupted', `${notice} Open ${providerName} to check before uploading again.`, [
      { text: 'Not Now', style: 'cancel' },
      { text: 'Already There', onPress: acknowledge },
      { text: 'Upload Again', onPress: () => void runUpload(resendInterruptedUpload, 'Upload Failed') },
    ]);
  };

  const runUpload = async (startUpload: typeof uploadSessionToProvider, failureTitle: FailureTitle) => {
    const failureMessage = `This workout could not be ${doneVerb} ${providerName}.`;
    setIsUploading(true);

    try {
      const outcome = await startUpload(sessionId, providerId);

      if (outcome.needsInterruptionDecision) {
        promptInterruptionDecision(outcome.errorMessage ?? `The last ${providerName} upload was interrupted.`);
        return;
      }

      if (outcome.alreadyUploading) {
        Alert.alert('Upload In Progress', `This workout is still being ${doneVerb} ${providerName}.`);
        return;
      }

      if (!outcome.success) {
        Alert.alert(failureTitle, outcome.errorMessage ?? failureMessage);
        return;
      }

      // Settled before this attempt could claim the row, so nothing was sent.
      if (outcome.alreadyUploaded) {
        Alert.alert(
          'Already Uploaded',
          `This workout was already marked as uploaded to ${providerName}, so nothing was sent again.`,
        );
        return;
      }

      const doneMessage = appendWarning(`This workout was ${doneVerb} ${providerName}.`, outcome.warningMessage);
      Alert.alert(doneTitle, doneMessage);
    } catch (error: unknown) {
      console.error(`[useProviderUpload] Failed to send the ride to ${providerName}:`, error);
      const reason = describeFailure(error, failureMessage);
      Alert.alert(failureTitle, reason);
    } finally {
      setIsUploading(false);
      readUploadBack();
    }
  };

  const runWhenConnected = async (failureTitle: FailureTitle) => {
    if (!isConnected()) {
      Alert.alert(`${providerName} Not Connected`, connectPrompt, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Go to Settings', onPress: () => router.push(SETTINGS_ROUTE) },
      ]);
      return;
    }

    await runUpload(uploadSessionToProvider, failureTitle);
  };

  const sendRide = () => runWhenConnected('Upload Failed');

  // `Check` on an `interrupted` row: the orchestrator never sends one, it hands the decision back.
  const checkInterruptedUpload = () => runWhenConnected('Upload Not Checked');

  // `Check` on a row stored as `uploading`: read the row again first. If the attempt has since
  // settled (uploaded, failed, interrupted), only show that, so a failed attempt is never
  // resent without an explicit Retry; an attempt still marked `uploading` goes to the
  // orchestrator, which reports it in progress or turns an orphan into `interrupted`.
  const checkStoredUpload = () => {
    let stored: PersistedProviderUpload | null;
    try {
      stored = refresh();
    } catch (error: unknown) {
      console.error(`[useProviderUpload] Failed to check the ${providerName} upload:`, error);
      const reason = describeFailure(error, 'The state of this upload could not be read.');
      Alert.alert('Upload Not Checked', reason);
      return;
    }

    if (stored?.uploadState === 'uploading') {
      void runWhenConnected('Upload Not Checked');
    }
  };

  const resolveSend = () => {
    switch (upload?.uploadState) {
      case 'uploading':
        return checkStoredUpload;
      case 'interrupted':
        return checkInterruptedUpload;
      case 'ready':
      case 'failed':
      case 'uploaded':
      case undefined:
        return sendRide;
    }
  };

  return {
    upload,
    isUploading,
    refresh,
    send: resolveSend(),
  };
}
