const RECONNECT_MESSAGE = 'The connection to Strava has expired. Disconnect Strava in Settings, then connect it again.';
const REFUSED_MESSAGE = 'Strava does not let this app upload right now.';
const RATE_LIMITED_MESSAGE = 'Strava is limiting uploads right now. Try again later.';

// Once Strava has the file, no text may say that the ride is or is not there: the app does not know.
export const STRAVA_UNCONFIRMED_MESSAGE = 'Strava did not confirm this ride, so it may already be there.';
export const STRAVA_UNANSWERED_UPLOAD_MESSAGE =
  'Strava did not answer, so this ride may already be there. Check your internet connection and Strava before you try again.';

export class StravaResponseError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'StravaResponseError';
  }
}

export class StravaConnectionLostError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StravaConnectionLostError';
  }
}

// Profile sync shows this message as it is.
export class StravaUnreachableError extends Error {
  constructor() {
    super('Strava did not answer. Check your internet connection and try again.');
    this.name = 'StravaUnreachableError';
  }
}

export function describeStravaUploadFailure(error: unknown): string | undefined {
  if (error instanceof StravaConnectionLostError) {
    return RECONNECT_MESSAGE;
  }

  if (error instanceof StravaUnreachableError) {
    return error.message;
  }

  if (!(error instanceof StravaResponseError)) {
    return undefined;
  }

  switch (error.status) {
    case 401:
      return RECONNECT_MESSAGE;
    case 403:
      return REFUSED_MESSAGE;
    case 429:
      return RATE_LIMITED_MESSAGE;
    default:
      return undefined;
  }
}
