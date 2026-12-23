import { StravaUnreachableError } from './stravaErrors';

// Expo's fetch rejects with an error class it does not export, so "no answer" gets its own class here.
export async function requestStrava(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error: unknown) {
    throw new StravaUnreachableError(`[stravaRequest] No answer from Strava: ${String(error)}`);
  }
}
