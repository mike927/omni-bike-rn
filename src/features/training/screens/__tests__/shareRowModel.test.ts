import type { PersistedProviderUpload, SessionUploadState } from '../../../../types/sessionPersistence';
import { deriveShareRow } from '../shareRowModel';

function upload(uploadState: SessionUploadState): PersistedProviderUpload {
  return {
    id: 'u1',
    sessionId: 's1',
    providerId: 'strava',
    uploadState,
    externalId: null,
    errorMessage: null,
    createdAtMs: 0,
    updatedAtMs: 0,
  };
}

const base = { providerLabel: 'Strava', upload: null, isUploading: false, available: true };

describe('deriveShareRow', () => {
  it('offers an upload for a ride that was never sent', () => {
    expect(deriveShareRow(base)).toEqual({
      status: 'Not uploaded yet',
      tone: 'muted',
      action: { label: 'Upload', accessibilityLabel: 'Upload to Strava', disabled: false },
    });
  });

  it('keeps the action visible but disabled while the provider is switched off', () => {
    const row = deriveShareRow({ ...base, available: false });
    expect(row.status).toBe('Not available right now');
    expect(row.action).toEqual({ label: 'Upload', accessibilityLabel: 'Upload to Strava', disabled: true });
  });

  it('disables the action while this screen runs an upload', () => {
    const row = deriveShareRow({ ...base, isUploading: true });
    expect(row.status).toBe('Uploading…');
    expect(row.action?.disabled).toBe(true);
  });

  it('keeps a stored uploading row tappable so it can be refreshed or found interrupted', () => {
    const row = deriveShareRow({ ...base, upload: upload('uploading') });
    expect(row.status).toBe('Uploading…');
    expect(row.action).toEqual({ label: 'Check', accessibilityLabel: 'Check Strava', disabled: false });
  });

  it('has nothing left to do once the ride is uploaded', () => {
    expect(deriveShareRow({ ...base, upload: upload('uploaded') })).toEqual({
      status: 'Uploaded',
      tone: 'done',
      action: null,
    });
  });

  it('asks for a retry after a failure and for a check after an interruption', () => {
    const failed = deriveShareRow({ ...base, upload: upload('failed') });
    expect(failed.status).toBe('Upload failed');
    expect(failed.tone).toBe('attention');
    expect(failed.action).toEqual({ label: 'Retry', accessibilityLabel: 'Retry Strava', disabled: false });

    const interrupted = deriveShareRow({ ...base, upload: upload('interrupted') });
    expect(interrupted.status).toBe('Upload interrupted');
    expect(interrupted.tone).toBe('attention');
    expect(interrupted.action).toEqual({ label: 'Check', accessibilityLabel: 'Check Strava', disabled: false });
  });

  it('treats a stored ready state like a ride that was never sent', () => {
    expect(deriveShareRow({ ...base, providerLabel: 'Apple Health', upload: upload('ready') }).action).toEqual({
      label: 'Upload',
      accessibilityLabel: 'Upload to Apple Health',
      disabled: false,
    });
  });
});
