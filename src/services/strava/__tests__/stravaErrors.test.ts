import {
  describeStravaUploadFailure,
  StravaConnectionLostError,
  StravaResponseError,
  StravaUnreachableError,
} from '../stravaErrors';

describe('describeStravaUploadFailure', () => {
  it.each([
    {
      cause: 'a lost connection',
      error: new StravaConnectionLostError('[stravaAuthService] Not connected to Strava.'),
      text: 'The connection to Strava has expired. Disconnect Strava in Settings, then connect it again.',
    },
    {
      cause: 'a 401',
      error: new StravaResponseError('[stravaApiClient] Upload failed (401): {}', 401),
      text: 'The connection to Strava has expired. Disconnect Strava in Settings, then connect it again.',
    },
    {
      cause: 'a 403',
      error: new StravaResponseError('[stravaApiClient] Upload failed (403): {}', 403),
      text: 'Strava does not let this app upload right now.',
    },
    {
      cause: 'a 429',
      error: new StravaResponseError('[stravaApiClient] Upload failed (429): {}', 429),
      text: 'Strava is limiting uploads right now. Try again later.',
    },
    {
      cause: 'a 500',
      error: new StravaResponseError('[stravaApiClient] Upload failed (500): {}', 500),
      text: undefined,
    },
    {
      cause: 'a request without an answer',
      error: new StravaUnreachableError('[stravaRequest] No answer from Strava.'),
      text: 'Strava did not answer. Check your internet connection and try again.',
    },
    { cause: 'a file error', error: new Error('disk is full'), text: undefined },
  ])('tells the rider what they can act on after $cause', ({ error, text }) => {
    expect(describeStravaUploadFailure(error)).toBe(text);
  });
});
