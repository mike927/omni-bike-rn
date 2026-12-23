import * as WebBrowser from 'expo-web-browser';
import { renderHook, act } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { authorizeWithStrava, disconnectStrava } from '../../../../services/strava/stravaAuthService';
import { useStravaConnectionStore } from '../../../../store/stravaConnectionStore';
import { useStravaConnection } from '../useStravaConnection';

jest.mock('expo-crypto', () => ({ randomUUID: () => '3f2b8c1e-6a4d-4e0b-9c57-1d2e3f4a5b6c' }));

jest.mock('../../../../services/strava/stravaAuthService', () => ({
  authorizeWithStrava: jest.fn(),
  disconnectStrava: jest.fn(),
}));

jest.mock('../../../../store/stravaConnectionStore', () => {
  const store = {
    connected: false,
    athlete: null,
    setConnected: jest.fn(),
    setDisconnected: jest.fn(),
  };
  return {
    useStravaConnectionStore: jest.fn((selector: (s: typeof store) => unknown) => selector(store)),
  };
});

const mockAuthorize = authorizeWithStrava as jest.Mock;
const mockDisconnect = disconnectStrava as jest.Mock;
const mockUseStore = useStravaConnectionStore as unknown as jest.Mock;

// Stable mock store functions — declared once so reference equality holds across renders.
const mockSetConnected = jest.fn();
const mockSetDisconnected = jest.fn();

type MockStoreState = {
  connected: boolean;
  athlete: { id: number; firstName: string; lastName: string } | null;
  setConnected: jest.Mock;
  setDisconnected: jest.Mock;
};

const SAMPLE_TOKENS = {
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: 9999999999,
  athlete: { id: 1, firstName: 'Jane', lastName: 'Rider' },
};

describe('useStravaConnection', () => {
  beforeEach(() => {
    mockUseStore.mockImplementation((selector: (s: MockStoreState) => unknown) =>
      selector({
        connected: false,
        athlete: null,
        setConnected: mockSetConnected,
        setDisconnected: mockSetDisconnected,
      }),
    );
  });

  it('returns isConnected=false and null athleteName when disconnected', async () => {
    const { result } = await renderHook(() => useStravaConnection());
    expect(result.current.isConnected).toBe(false);
    expect(result.current.athleteName).toBeNull();
  });

  it('returns isConnected=true and formatted athleteName when connected', async () => {
    mockUseStore.mockImplementation((selector: (s: MockStoreState) => unknown) =>
      selector({
        connected: true,
        athlete: SAMPLE_TOKENS.athlete,
        setConnected: mockSetConnected,
        setDisconnected: mockSetDisconnected,
      }),
    );
    const { result } = await renderHook(() => useStravaConnection());
    expect(result.current.isConnected).toBe(true);
    expect(result.current.athleteName).toBe('Jane Rider');
  });

  describe('connect', () => {
    it('calls authorizeWithStrava and returns success', async () => {
      mockAuthorize.mockResolvedValue(SAMPLE_TOKENS);
      const { result } = await renderHook(() => useStravaConnection());

      const outcome = await act(() => result.current.connect());

      expect(outcome.success).toBe(true);
      expect(mockAuthorize).toHaveBeenCalled();
    });

    it('returns failure when authorizeWithStrava throws', async () => {
      mockAuthorize.mockRejectedValue(new Error('Auth cancelled'));
      const { result } = await renderHook(() => useStravaConnection());

      const outcome = await act(() => result.current.connect());

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toContain('Auth cancelled');
    });

    it('names the missing permission and stays disconnected when the rider refuses one on the consent page', async () => {
      const { authorizeWithStrava: authorizeForReal } = jest.requireActual(
        '../../../../services/strava/stravaAuthService',
      );
      mockAuthorize.mockImplementationOnce(authorizeForReal);
      const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        json: async () => ({ access_token: 'access', refresh_token: 'refresh', expires_at: 9999999999 }),
      } as Response);
      const addListenerMock = jest.spyOn(Linking, 'addEventListener').mockImplementation((_type, handler) => {
        (WebBrowser.openBrowserAsync as jest.Mock).mockImplementation((authUrl: string) => {
          const state = new URL(authUrl).searchParams.get('state');
          handler({
            url: `omnibike://localhost/oauth/callback?code=code-123&scope=read,activity:read_all,profile:read_all&state=${state}`,
          });
          return new Promise(() => {});
        });
        return { remove: jest.fn() } as unknown as ReturnType<typeof Linking.addEventListener>;
      });

      try {
        const { result } = await renderHook(() => useStravaConnection());

        const outcome = await act(() => result.current.connect());

        expect(outcome).toEqual({ success: false, errorMessage: expect.stringContaining('upload your rides') });
        expect(outcome.errorMessage).not.toContain('[stravaAuthService]');
        expect(mockSetConnected).not.toHaveBeenCalled();
      } finally {
        fetchMock.mockRestore();
        addListenerMock.mockRestore();
      }
    });
  });

  describe('disconnect', () => {
    it('calls disconnectStrava and returns success', async () => {
      mockDisconnect.mockResolvedValue(undefined);
      const { result } = await renderHook(() => useStravaConnection());

      const outcome = await act(() => result.current.disconnect());

      expect(outcome.success).toBe(true);
      expect(mockDisconnect).toHaveBeenCalled();
    });

    it('returns failure when disconnectStrava throws', async () => {
      mockDisconnect.mockRejectedValue(new Error('Network error'));
      const { result } = await renderHook(() => useStravaConnection());

      const outcome = await act(() => result.current.disconnect());

      expect(outcome.success).toBe(false);
      expect(outcome.errorMessage).toContain('Network error');
    });
  });
});
