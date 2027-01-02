import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import { authorizeWithStrava, disconnectStrava, getValidAccessToken, refreshAccessToken } from '../stravaAuthService';
import { StravaConnectionLostError, StravaResponseError, StravaUnreachableError } from '../stravaErrors';
import { removeTokens, loadTokens, saveTokens } from '../stravaTokenStorage';
import type { StravaTokens } from '../strava.types';

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(),
  dismissBrowser: jest.fn(),
  openAuthSessionAsync: jest.fn(),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => 'test-state-uuid'),
}));
jest.mock('../stravaTokenStorage');
jest.mock('../stravaConstants', () => ({
  ...jest.requireActual('../stravaConstants'),
  STRAVA_CLIENT_ID: 'test-client-id',
  STRAVA_CLIENT_SECRET: 'test-client-secret',
}));

const mockOpenBrowser = WebBrowser.openBrowserAsync as jest.Mock;
const mockDismissBrowser = WebBrowser.dismissBrowser as jest.Mock;
const mockLoadTokens = loadTokens as jest.Mock;
const mockSaveTokens = saveTokens as jest.Mock;
const mockRemoveTokens = removeTokens as jest.Mock;

type UrlEventHandler = (event: { url: string }) => void;

interface LinkingMockState {
  handler: UrlEventHandler | null;
  removeCount: number;
}

const linkingMock: LinkingMockState = { handler: null, removeCount: 0 };

function fireRedirect(url: string): void {
  if (!linkingMock.handler) {
    throw new Error('Linking listener was not registered');
  }
  linkingMock.handler({ url });
}

/** Returns a Promise + a resolver that lets a test control when openBrowserAsync settles. */
function deferredBrowserResult() {
  let resolveFn: (value: { type: 'dismiss' | 'cancel' }) => void = () => {};
  const promise = new Promise<{ type: 'dismiss' | 'cancel' }>((resolve) => {
    resolveFn = resolve;
  });
  return { promise, resolveFn };
}

const FAR_FUTURE_EXPIRES_AT = Math.floor(Date.now() / 1000) + 7200;

const SAMPLE_TOKENS: StravaTokens = {
  accessToken: 'access-abc',
  refreshToken: 'refresh-xyz',
  expiresAt: FAR_FUTURE_EXPIRES_AT,
  athlete: { id: 1, firstName: 'Jane', lastName: 'Rider' },
};

const MOCK_TOKEN_RESPONSE = {
  access_token: 'new-access',
  refresh_token: 'new-refresh',
  expires_at: FAR_FUTURE_EXPIRES_AT,
  athlete: { id: 1, firstname: 'Jane', lastname: 'Rider' },
};

beforeEach(() => {
  global.fetch = jest.fn();
  linkingMock.handler = null;
  linkingMock.removeCount = 0;
  mockDismissBrowser.mockResolvedValue(undefined);

  jest.spyOn(Linking, 'addEventListener').mockImplementation((_type, handler) => {
    linkingMock.handler = handler as UrlEventHandler;
    return {
      remove: () => {
        linkingMock.removeCount += 1;
        linkingMock.handler = null;
      },
    } as ReturnType<typeof Linking.addEventListener>;
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('authorizeWithStrava', () => {
  it('exchanges code for tokens and saves them when the Linking listener fires', async () => {
    const browser = deferredBrowserResult();
    mockOpenBrowser.mockReturnValue(browser.promise);
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => MOCK_TOKEN_RESPONSE,
    });
    mockSaveTokens.mockResolvedValue(undefined);

    const pending = authorizeWithStrava();
    // Simulate iOS dispatching the deep-link callback from Strava's 302.
    fireRedirect(
      'omnibike://localhost/oauth/callback?code=auth-code-123&scope=read,activity:write,activity:read_all,profile:read_all&state=test-state-uuid',
    );
    const result = await pending;

    expect(result.accessToken).toBe('new-access');
    expect(result.athlete.firstName).toBe('Jane');
    expect(mockSaveTokens).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'new-access' }));
    expect(mockDismissBrowser).toHaveBeenCalledTimes(1);
    expect(linkingMock.removeCount).toBe(1);
  });

  it('throws when user closes the Safari sheet before redirecting back', async () => {
    mockOpenBrowser.mockResolvedValue({ type: 'cancel' });

    await expect(authorizeWithStrava()).rejects.toThrow('cancelled or failed');
    expect(linkingMock.removeCount).toBe(1);
    expect(mockDismissBrowser).not.toHaveBeenCalled();
  });

  it('throws when the redirect URL has no code', async () => {
    const browser = deferredBrowserResult();
    mockOpenBrowser.mockReturnValue(browser.promise);

    const pending = authorizeWithStrava();
    fireRedirect('omnibike://localhost/oauth/callback?error=access_denied&state=test-state-uuid');

    await expect(pending).rejects.toThrow('access_denied');
    expect(linkingMock.removeCount).toBe(1);
  });

  it('throws when token exchange HTTP request fails', async () => {
    const browser = deferredBrowserResult();
    mockOpenBrowser.mockReturnValue(browser.promise);
    (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 401, text: async () => 'Unauthorized' });

    const pending = authorizeWithStrava();
    fireRedirect('omnibike://localhost/oauth/callback?code=code-123&state=test-state-uuid');

    await expect(pending).rejects.toThrow('401');
  });

  it('ignores deep links that do not match the Strava redirect URI', async () => {
    const browser = deferredBrowserResult();
    mockOpenBrowser.mockReturnValue(browser.promise);
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => MOCK_TOKEN_RESPONSE,
    });
    mockSaveTokens.mockResolvedValue(undefined);

    const pending = authorizeWithStrava();
    // Unrelated deep link on the same scheme must not resolve the auth flow.
    fireRedirect('omnibike://some-other-path?foo=bar');
    // Now fire the real callback.
    fireRedirect('omnibike://localhost/oauth/callback?code=auth-code-999&state=test-state-uuid');

    const result = await pending;
    expect(result.accessToken).toBe('new-access');
  });

  it('rejects an injected callback whose state does not match (CSRF defense)', async () => {
    const browser = deferredBrowserResult();
    mockOpenBrowser.mockReturnValue(browser.promise);
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => MOCK_TOKEN_RESPONSE,
    });
    mockSaveTokens.mockResolvedValue(undefined);

    const pending = authorizeWithStrava();
    fireRedirect('omnibike://localhost/oauth/callback?code=injected-code&state=attacker-state');

    await expect(pending).rejects.toThrow('state mismatch');
    // The injected code must never be exchanged or persisted.
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockSaveTokens).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent calls to authorizeWithStrava', async () => {
    const browser = deferredBrowserResult();
    mockOpenBrowser.mockReturnValue(browser.promise);
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => MOCK_TOKEN_RESPONSE,
    });
    mockSaveTokens.mockResolvedValue(undefined);

    const [a, b] = [authorizeWithStrava(), authorizeWithStrava()];
    fireRedirect('omnibike://localhost/oauth/callback?code=shared-code&state=test-state-uuid');

    const [resultA, resultB] = await Promise.all([a, b]);
    expect(resultA).toBe(resultB);
    // Only one Safari sheet should have been opened for both callers.
    expect(mockOpenBrowser).toHaveBeenCalledTimes(1);
  });

  describe('accepted permissions', () => {
    const EVERY_SCOPE = '&scope=read,activity:write,activity:read_all,profile:read_all';

    function authorizeWithRedirectQuery(query: string): Promise<StravaTokens> {
      const browser = deferredBrowserResult();
      mockOpenBrowser.mockReturnValue(browser.promise);
      mockSaveTokens.mockResolvedValue(undefined);

      const pending = authorizeWithStrava();
      fireRedirect(`omnibike://localhost/oauth/callback?code=auth-code-123&state=test-state-uuid${query}`);
      return pending;
    }

    beforeEach(() => {
      (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => MOCK_TOKEN_RESPONSE });
    });

    test.each([
      { refused: 'activity:write', accepted: 'read,activity:read_all,profile:read_all', named: 'upload your rides' },
      {
        refused: 'activity:read_all',
        accepted: 'read,activity:write,profile:read_all',
        named: 'see all your activities',
      },
      {
        refused: 'profile:read_all',
        accepted: 'read,activity:write,activity:read_all',
        named: 'see your full profile',
      },
    ])('names only the missing permission when the rider refuses $refused', async ({ accepted, named }) => {
      let message = '';
      await authorizeWithRedirectQuery(`&scope=${accepted}`).catch((error: unknown) => {
        message = String(error);
      });

      const listedPermissions = message.split('\n').filter((line) => line.startsWith('•'));
      expect(listedPermissions).toEqual([expect.stringContaining(named)]);
    });

    test.each(['&scope=read', '&scope='])('names every needed permission when the redirect has "%s"', async (query) => {
      await expect(authorizeWithRedirectQuery(query)).rejects.toThrow(
        /upload your rides[^]*see all your activities[^]*see your full profile/,
      );
    });

    test('neither exchanges the code nor saves tokens when a permission is missing', async () => {
      await expect(authorizeWithRedirectQuery('&scope=read,activity:write')).rejects.toThrow('see your full profile');

      expect(global.fetch).not.toHaveBeenCalled();
      expect(mockSaveTokens).not.toHaveBeenCalled();
    });

    test('makes Strava show its consent page again only on the try after a refusal', async () => {
      await authorizeWithRedirectQuery(EVERY_SCOPE);
      mockOpenBrowser.mockClear();

      await expect(authorizeWithRedirectQuery('&scope=read')).rejects.toThrow('Tap Connect again');
      await authorizeWithRedirectQuery(EVERY_SCOPE);
      await authorizeWithRedirectQuery(EVERY_SCOPE);

      const approvalPrompts = mockOpenBrowser.mock.calls.map(([authUrl]: [string]) =>
        new URL(authUrl).searchParams.get('approval_prompt'),
      );
      expect(approvalPrompts).toEqual(['auto', 'force', 'auto']);
    });

    test.each([
      {
        redirect: 'a space-delimited scope',
        query: '&scope=read%20activity:write%20activity:read_all%20profile:read_all',
      },
      { redirect: 'no read scope', query: '&scope=activity:write,activity:read_all,profile:read_all' },
      { redirect: 'no scope parameter', query: '' },
    ])('connects when the redirect has $redirect', async ({ query }) => {
      const tokens = await authorizeWithRedirectQuery(query);

      expect(tokens.accessToken).toBe('new-access');
      expect(mockSaveTokens).toHaveBeenCalledWith(tokens);
    });
  });
});

describe('refreshAccessToken', () => {
  it('posts with refresh_token grant and saves new tokens', async () => {
    mockLoadTokens.mockResolvedValue(SAMPLE_TOKENS);
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ ...MOCK_TOKEN_RESPONSE, athlete: undefined }),
    });
    mockSaveTokens.mockResolvedValue(undefined);

    const result = await refreshAccessToken();

    expect(result.accessToken).toBe('new-access');
    // Athlete carried over from stored tokens when absent in refresh response.
    expect(result.athlete).toEqual(SAMPLE_TOKENS.athlete);

    const fetchCall = (global.fetch as jest.Mock).mock.calls[0];
    const body = JSON.parse(fetchCall[1].body as string) as Record<string, string>;
    expect(body.grant_type).toBe('refresh_token');
    expect(body.refresh_token).toBe(SAMPLE_TOKENS.refreshToken);
  });

  it('throws when no tokens are stored', async () => {
    mockLoadTokens.mockResolvedValue(null);
    await expect(refreshAccessToken()).rejects.toThrow(StravaConnectionLostError);
  });

  it.each([
    { status: 400, error: StravaConnectionLostError },
    { status: 401, error: StravaConnectionLostError },
    { status: 503, error: StravaResponseError },
  ])('throws a $error.name when Strava answers the refresh with $status', async ({ status, error }) => {
    mockLoadTokens.mockResolvedValue(SAMPLE_TOKENS);
    (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status, text: async () => '{}' });

    await expect(refreshAccessToken()).rejects.toThrow(error);
  });
});

describe('getValidAccessToken', () => {
  it('throws a StravaUnreachableError when the refresh gets no answer', async () => {
    mockLoadTokens.mockResolvedValue({ ...SAMPLE_TOKENS, expiresAt: Math.floor(Date.now() / 1000) - 60 });
    (global.fetch as jest.Mock).mockRejectedValue(
      new Error('fetch failed: The Internet connection appears to be offline.'),
    );

    await expect(getValidAccessToken()).rejects.toThrow(new StravaUnreachableError());
  });

  it('returns stored token when not expired', async () => {
    mockLoadTokens.mockResolvedValue(SAMPLE_TOKENS);
    const token = await getValidAccessToken();
    expect(token).toBe(SAMPLE_TOKENS.accessToken);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('refreshes and returns new token when near expiry', async () => {
    const expiredTokens: StravaTokens = { ...SAMPLE_TOKENS, expiresAt: Math.floor(Date.now() / 1000) - 60 };
    mockLoadTokens.mockResolvedValue(expiredTokens);
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => MOCK_TOKEN_RESPONSE,
    });
    mockSaveTokens.mockResolvedValue(undefined);

    const token = await getValidAccessToken();
    expect(token).toBe('new-access');
  });

  it('throws when not connected', async () => {
    mockLoadTokens.mockResolvedValue(null);
    await expect(getValidAccessToken()).rejects.toThrow(StravaConnectionLostError);
  });

  it('issues only one refresh request when called concurrently with an expired token', async () => {
    const expiredTokens: StravaTokens = { ...SAMPLE_TOKENS, expiresAt: Math.floor(Date.now() / 1000) - 60 };
    mockLoadTokens.mockResolvedValue(expiredTokens);
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => MOCK_TOKEN_RESPONSE,
    });
    mockSaveTokens.mockResolvedValue(undefined);

    const [token1, token2] = await Promise.all([getValidAccessToken(), getValidAccessToken()]);

    expect(token1).toBe('new-access');
    expect(token2).toBe('new-access');
    // Both callers share one refresh — fetch should be called exactly once.
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});

describe('disconnectStrava', () => {
  it('calls deauth endpoint and clears tokens', async () => {
    mockLoadTokens.mockResolvedValue(SAMPLE_TOKENS);
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true });
    mockRemoveTokens.mockResolvedValue(undefined);

    await disconnectStrava();

    const fetchCall = (global.fetch as jest.Mock).mock.calls[0];
    expect(fetchCall[0]).toContain('deauthorize');
    expect(mockRemoveTokens).toHaveBeenCalled();
  });

  it('clears tokens even when deauth request fails', async () => {
    mockLoadTokens.mockResolvedValue(SAMPLE_TOKENS);
    (global.fetch as jest.Mock).mockRejectedValue(new Error('network error'));
    mockRemoveTokens.mockResolvedValue(undefined);

    await disconnectStrava();

    expect(mockRemoveTokens).toHaveBeenCalled();
  });

  it('clears tokens when no stored tokens exist', async () => {
    mockLoadTokens.mockResolvedValue(null);
    mockRemoveTokens.mockResolvedValue(undefined);

    await disconnectStrava();

    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockRemoveTokens).toHaveBeenCalled();
  });
});
