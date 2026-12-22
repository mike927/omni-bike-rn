import type { PersistedProviderUpload } from '../../../types/sessionPersistence';

export interface ShareRowAction {
  readonly label: string;
  /** Names the provider, since the visible label alone ("Retry") does not. */
  readonly accessibilityLabel: string;
  readonly disabled: boolean;
}

export interface ShareRowView {
  /** One short line under the provider name. */
  readonly status: string;
  readonly tone: 'muted' | 'done' | 'attention';
  /** `null` once there is nothing left to do (uploaded). */
  readonly action: ShareRowAction | null;
}

export interface ShareRowInput {
  readonly providerLabel: string;
  readonly upload: PersistedProviderUpload | null;
  readonly isUploading: boolean;
  /** `false` when the provider is switched off for now (the Strava feature flag). */
  readonly available: boolean;
}

/**
 * What one provider row on the Summary says and offers. The longer explanation of a
 * failed or interrupted upload stays in the caption under the rows.
 */
export function deriveShareRow({ providerLabel, upload, isUploading, available }: ShareRowInput): ShareRowView {
  if (!available) {
    return {
      status: 'Not available right now',
      tone: 'muted',
      action: { label: 'Upload', accessibilityLabel: `Upload to ${providerLabel}`, disabled: true },
    };
  }
  if (isUploading) {
    return {
      status: 'Uploading…',
      tone: 'muted',
      action: { label: 'Uploading…', accessibilityLabel: `Uploading to ${providerLabel}`, disabled: true },
    };
  }
  switch (upload?.uploadState) {
    // A stored `uploading` row with no upload running here may be one this screen started
    // before it was reopened, or one the app lost track of. It stays tappable: the tap lets
    // the orchestrator refresh the row, or turn an orphan into `interrupted` and ask.
    case 'uploading':
      return {
        status: 'Uploading…',
        tone: 'muted',
        action: { label: 'Check', accessibilityLabel: `Check ${providerLabel}`, disabled: false },
      };
    case 'uploaded':
      return { status: 'Uploaded', tone: 'done', action: null };
    // An interrupted attempt is not a failure: the ride may already be there, so the
    // action invites a check rather than promising another send.
    case 'interrupted':
      return {
        status: 'Upload interrupted',
        tone: 'attention',
        action: { label: 'Check', accessibilityLabel: `Check ${providerLabel}`, disabled: false },
      };
    case 'failed':
      return {
        status: 'Upload failed',
        tone: 'attention',
        action: { label: 'Retry', accessibilityLabel: `Retry ${providerLabel}`, disabled: false },
      };
    case 'ready':
    case undefined:
      return {
        status: 'Not uploaded yet',
        tone: 'muted',
        action: { label: 'Upload', accessibilityLabel: `Upload to ${providerLabel}`, disabled: false },
      };
  }
}
