const RECONNECT_MESSAGE = 'The connection to Strava has expired. Reconnect Strava in Settings.';
const REFUSED_MESSAGE = 'Strava does not let this app upload right now.';
const RATE_LIMITED_MESSAGE = 'Strava is limiting uploads right now. Try again later.';

/** The rider's text once Strava has the file: whether the ride is there is not known. */
export const STRAVA_UNCONFIRMED_MESSAGE = 'Strava received this ride but has not confirmed it.';

/** Strava answered with an error status. */
export class StravaResponseError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'StravaResponseError';
  }
}

/** The stored tokens are gone or refused: only connecting again helps. */
export class StravaConnectionLostError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StravaConnectionLostError';
  }
}

/** The rider's text for a failure before Strava has the file, or `undefined` when it tells them nothing useful. */
export function describeStravaUploadFailure(error: unknown): string | undefined {
  if (error instanceof StravaConnectionLostError) {
    return RECONNECT_MESSAGE;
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
