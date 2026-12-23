import { describeStravaUploadFailure, StravaConnectionLostError, StravaResponseError } from '../stravaErrors';

describe('describeStravaUploadFailure', () => {
  it.each([
    {
      cause: 'a lost connection',
      error: new StravaConnectionLostError('[stravaAuthService] Not connected to Strava.'),
      text: 'The connection to Strava has expired. Reconnect Strava in Settings.',
    },
    {
      cause: 'a 401',
      error: new StravaResponseError('[stravaApiClient] Upload failed (401): {}', 401),
      text: 'The connection to Strava has expired. Reconnect Strava in Settings.',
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
    { cause: 'a network error', error: new TypeError('Network request failed'), text: undefined },
  ])('tells the rider what they can act on after $cause', ({ error, text }) => {
    expect(describeStravaUploadFailure(error)).toBe(text);
  });
});
