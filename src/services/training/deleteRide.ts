import { deleteSession } from '../db/trainingSessionRepository';
import { isRideUploading } from '../export/uploadOrchestrator';

export type RideDeletionOutcome = 'deleted' | 'uploading';

// The check and the delete stay in one synchronous step, so no upload can start between them.
export function deleteRide(sessionId: string): RideDeletionOutcome {
  if (isRideUploading(sessionId)) {
    return 'uploading';
  }

  deleteSession(sessionId);
  return 'deleted';
}
