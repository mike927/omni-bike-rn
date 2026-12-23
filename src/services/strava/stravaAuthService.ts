import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import {
  STRAVA_AUTH_URL,
  STRAVA_CLIENT_ID,
  STRAVA_CLIENT_SECRET,
  STRAVA_DEAUTH_URL,
  STRAVA_NEEDED_PERMISSIONS,
  STRAVA_REDIRECT_URI,
  STRAVA_SCOPES,
  STRAVA_TOKEN_URL,
  TOKEN_EXPIRY_BUFFER_MS,
} from './stravaConstants';
import { StravaConnectionLostError, StravaResponseError } from './stravaErrors';
import { requestStrava } from './stravaRequest';
import { removeTokens, loadTokens, saveTokens } from './stravaTokenStorage';
import type { StravaAthlete, StravaTokenResponse, StravaTokens } from './strava.types';

interface StravaRedirect {
  code: string;
  acceptedScope: string | null;
}

/** Promise-based mutex to prevent concurrent token refreshes. */
let refreshPromise: Promise<StravaTokens> | null = null;

/** Promise-based mutex to prevent concurrent authorization flows (e.g. double-tap). */
let authorizePromise: Promise<StravaTokens> | null = null;

// Strava may keep a partial grant and skip its consent page the next time, so the rider could never add the rest.
let isConsentPageRequired = false;

function parseAthleteFromResponse(raw: StravaTokenResponse['athlete']): StravaAthlete {
  return {
    id: raw?.id ?? 0,
    firstName: raw?.firstname ?? '',
    lastName: raw?.lastname ?? '',
  };
}

function listMissingPermissions(acceptedScope: string | null): string[] {
  // Not a refusal: treating it as one would lock out every rider if Strava left the parameter out.
  if (acceptedScope === null) {
    return [];
  }

  // Strava does not document the separator of the redirect; its token response uses spaces, redirects seen use commas.
  const acceptedScopeNames = acceptedScope.split(/[\s,]+/);
  const acceptedScopes = new Set(acceptedScopeNames);
  const isMissing = ({ scope }: { scope: string }) => !acceptedScopes.has(scope);
  return STRAVA_NEEDED_PERMISSIONS.filter(isMissing).map(({ purpose }) => purpose);
}

function buildMissingPermissionsMessage(missingPermissions: string[]): string {
  const permissionList = missingPermissions.map((permission) => `• ${permission}`).join('\n');
  return `Omni Bike still needs your permission to:\n\n${permissionList}\n\nTap Connect again and leave every box on the Strava page checked.`;
}

async function exchangeCodeForTokens(code: string): Promise<StravaTokens> {
  const response = await fetch(STRAVA_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: STRAVA_CLIENT_ID,
      client_secret: STRAVA_CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`[stravaAuthService] Token exchange failed (${response.status}): ${text}`);
  }

  const tokenResponse = (await response.json()) as StravaTokenResponse;
  const tokens: StravaTokens = {
    accessToken: tokenResponse.access_token,
    refreshToken: tokenResponse.refresh_token,
    expiresAt: tokenResponse.expires_at,
    athlete: parseAthleteFromResponse(tokenResponse.athlete),
  };
  await saveTokens(tokens);
  return tokens;
}

export async function authorizeWithStrava(): Promise<StravaTokens> {
  authorizePromise ??= runAuthorize().finally(() => {
    authorizePromise = null;
  });
  return authorizePromise;
}

async function runAuthorize(): Promise<StravaTokens> {
  // CSRF state: a single-use nonce echoed back on the callback and verified
  // before we exchange the code, so an injected deep link can't drive the flow.
  const state = Crypto.randomUUID();
  const params = new URLSearchParams({
    client_id: STRAVA_CLIENT_ID,
    redirect_uri: STRAVA_REDIRECT_URI,
    response_type: 'code',
    approval_prompt: isConsentPageRequired ? 'force' : 'auto',
    scope: STRAVA_SCOPES,
    state,
  });
  const authUrl = `${STRAVA_AUTH_URL}?${params.toString()}`;

  const { code, acceptedScope } = await awaitRedirect(authUrl, state);

  const missingPermissions = listMissingPermissions(acceptedScope);
  isConsentPageRequired = missingPermissions.length > 0;
  if (isConsentPageRequired) {
    const missingPermissionsMessage = buildMissingPermissionsMessage(missingPermissions);
    throw new Error(missingPermissionsMessage);
  }

  return exchangeCodeForTokens(code);
}

/** Exact protocol + host + path match for the OAuth callback, ignoring query. */
function isStravaRedirect(url: string): boolean {
  try {
    const incoming = new URL(url);
    const expected = new URL(STRAVA_REDIRECT_URI);
    return (
      incoming.protocol === expected.protocol &&
      incoming.host === expected.host &&
      incoming.pathname === expected.pathname
    );
  } catch {
    return false;
  }
}

/**
 * Opens Strava's authorize page in an in-app Safari sheet and resolves with the
 * authorization code and the accepted scope when iOS dispatches the `omnibike://` deep-link callback.
 *
 * Why `openBrowserAsync` + `Linking` instead of `openAuthSessionAsync`:
 * the latter wraps `ASWebAuthenticationSession`, which hangs on
 * `accounts.google.com` during Strava's post-consent redirect chain for
 * Google-linked accounts. `SFSafariViewController` behaves as standard Safari
 * to Google's auth flow and completes the handshake correctly.
 */
async function awaitRedirect(authUrl: string, expectedState: string): Promise<StravaRedirect> {
  return new Promise<StravaRedirect>((resolve, reject) => {
    let settled = false;

    const subscription = Linking.addEventListener('url', ({ url }) => {
      if (settled || !isStravaRedirect(url)) {
        return;
      }
      settled = true;
      subscription.remove();
      void WebBrowser.dismissBrowser();

      const parsed = new URL(url);

      // Reject any callback whose state doesn't match the nonce we issued.
      if (parsed.searchParams.get('state') !== expectedState) {
        reject(new Error('[stravaAuthService] OAuth state mismatch — ignoring callback (possible CSRF).'));
        return;
      }

      const returnedCode = parsed.searchParams.get('code');
      if (returnedCode) {
        resolve({ code: returnedCode, acceptedScope: parsed.searchParams.get('scope') });
      } else {
        const error = parsed.searchParams.get('error') ?? 'unknown';
        reject(new Error(`[stravaAuthService] No authorization code returned. Strava error: ${error}`));
      }
    });

    WebBrowser.openBrowserAsync(authUrl)
      .then(() => {
        if (settled) {
          return;
        }
        settled = true;
        subscription.remove();
        reject(new Error('[stravaAuthService] Strava authorization was cancelled or failed.'));
      })
      .catch((error: unknown) => {
        if (settled) {
          return;
        }
        settled = true;
        subscription.remove();
        reject(error instanceof Error ? error : new Error(String(error)));
      });
  });
}

export async function refreshAccessToken(): Promise<StravaTokens> {
  const stored = await loadTokens();
  if (!stored) {
    throw new StravaConnectionLostError('[stravaAuthService] Cannot refresh: no tokens stored.');
  }

  const response = await requestStrava(STRAVA_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: STRAVA_CLIENT_ID,
      client_secret: STRAVA_CLIENT_SECRET,
      refresh_token: stored.refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    const message = `[stravaAuthService] Token refresh failed (${response.status}): ${text}`;
    const refusesTokens = response.status === 400 || response.status === 401;
    throw refusesTokens ? new StravaConnectionLostError(message) : new StravaResponseError(message, response.status);
  }

  const tokenResponse = (await response.json()) as StravaTokenResponse;
  const tokens: StravaTokens = {
    accessToken: tokenResponse.access_token,
    refreshToken: tokenResponse.refresh_token,
    expiresAt: tokenResponse.expires_at,
    athlete: stored.athlete,
  };
  await saveTokens(tokens);
  return tokens;
}

export async function getValidAccessToken(): Promise<string> {
  const stored = await loadTokens();
  if (!stored) {
    throw new StravaConnectionLostError('[stravaAuthService] Not connected to Strava.');
  }

  const nowMs = Date.now();
  const expiresAtMs = stored.expiresAt * 1000;
  if (nowMs < expiresAtMs - TOKEN_EXPIRY_BUFFER_MS) {
    return stored.accessToken;
  }

  // Deduplicate concurrent refresh calls.
  refreshPromise ??= refreshAccessToken().finally(() => {
    refreshPromise = null;
  });

  const refreshed = await refreshPromise;
  return refreshed.accessToken;
}

export async function disconnectStrava(): Promise<void> {
  const stored = await loadTokens();
  if (stored) {
    try {
      await fetch(STRAVA_DEAUTH_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${stored.accessToken}` },
      });
    } catch (error: unknown) {
      console.error('[stravaAuthService] Deauth request failed (continuing with local clear):', error);
    }
  }
  await removeTokens();
}
