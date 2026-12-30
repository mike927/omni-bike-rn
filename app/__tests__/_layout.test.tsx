import { Children, isValidElement, type ReactNode } from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import type * as ReactNative from 'react-native';

import RootLayout from '../_layout';
import { initializeDatabase } from '../../src/services/db/migrations';
import { useSavedGearStore } from '../../src/store/savedGearStore';
import { useAppPreferencesStore } from '../../src/store/appPreferencesStore';
import { useProviderGearLinkStore } from '../../src/store/providerGearLinkStore';
import { useStravaConnectionStore } from '../../src/store/stravaConnectionStore';
import { useAppleHealthConnectionStore } from '../../src/store/appleHealthConnectionStore';
import { useUserProfileStore } from '../../src/store/userProfileStore';

const mockUseSegments = jest.fn();
const mockReactNative = jest.requireActual<typeof ReactNative>('react-native');
const MockStack = Object.assign(
  function MockStackComponent({ children }: { children: ReactNode }) {
    return (
      <>
        {Children.map(children, (child) => {
          if (!isValidElement<{ name?: string }>(child) || typeof child.props.name !== 'string') {
            return null;
          }

          return <mockReactNative.Text key={child.props.name}>{child.props.name}</mockReactNative.Text>;
        })}
      </>
    );
  },
  {
    Screen() {
      return null;
    },
  },
);
const mockRedirect = jest.fn();

jest.mock('expo-router', () => {
  return {
    Redirect: ({ href }: { href: string }) => {
      mockRedirect(href);
      return <mockReactNative.Text>{`Redirect:${href}`}</mockReactNative.Text>;
    },
    Stack: MockStack,
    DarkTheme: { colors: {} },
    ThemeProvider: ({ children }: { children: ReactNode }) => children,
    useSegments: () => mockUseSegments(),
  };
});

jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));

jest.mock('../../src/services/db/migrations', () => ({
  initializeDatabase: jest.fn(),
}));

jest.mock('../../src/store/savedGearStore', () => ({
  useSavedGearStore: jest.fn(),
}));

jest.mock('../../src/store/appPreferencesStore', () => ({
  useAppPreferencesStore: jest.fn(),
}));

jest.mock('../../src/store/providerGearLinkStore', () => ({
  useProviderGearLinkStore: jest.fn(),
}));

jest.mock('../../src/store/stravaConnectionStore', () => ({
  useStravaConnectionStore: jest.fn(),
}));

jest.mock('../../src/store/appleHealthConnectionStore', () => ({
  useAppleHealthConnectionStore: jest.fn(),
}));

jest.mock('../../src/store/userProfileStore', () => ({
  useUserProfileStore: jest.fn(),
}));

jest.mock('../../src/services/export/registerExportProviders', () => ({
  registerExportProviders: jest.fn(),
}));

jest.mock('../../src/features/integrations/hooks/useAppleHealthPermissionsLifecycle', () => ({
  useAppleHealthPermissionsLifecycle: jest.fn(),
}));

jest.mock('../../src/features/training/hooks/useKeepAwakeLifecycle', () => ({
  useKeepAwakeLifecycle: jest.fn(),
}));

jest.mock('../../src/features/training/hooks/useTrainingSessionLifecycle', () => ({
  useTrainingSessionLifecycle: jest.fn(),
}));

jest.mock('../../src/features/training/hooks/useTrainingSessionPersistenceLifecycle', () => ({
  useTrainingSessionPersistenceLifecycle: jest.fn(),
}));

jest.mock('../../src/features/training/hooks/useInterruptedSessionRecoveryLifecycle', () => ({
  useInterruptedSessionRecoveryLifecycle: jest.fn(),
}));

jest.mock('../../src/features/gear/hooks/useWatchHrLifecycle', () => ({
  useWatchHrLifecycle: jest.fn(),
}));

jest.mock('../../src/features/gear/hooks/useAutoReconnectLifecycle', () => ({
  useAutoReconnectLifecycle: jest.fn(),
}));

jest.mock('expo-drizzle-studio-plugin', () => ({
  useDrizzleStudio: jest.fn(),
}));

jest.mock('../../src/services/db/database', () => ({
  getSQLiteDatabase: jest.fn(),
}));

describe('RootLayout onboarding gate', () => {
  const savedGearState = {
    hydrate: jest.fn().mockResolvedValue(undefined),
  };

  const appPreferencesState = {
    hydrate: jest.fn().mockResolvedValue(undefined),
    hydrated: true,
    onboardingCompleted: false,
  };

  const providerGearLinkState = {
    hydrate: jest.fn().mockResolvedValue(undefined),
    hydrated: true,
  };

  const stravaConnectionState = {
    hydrate: jest.fn().mockResolvedValue(undefined),
    hydrated: true,
  };

  const appleHealthConnectionState = {
    hydrate: jest.fn().mockResolvedValue(undefined),
    hydrated: true,
  };

  const userProfileState = {
    hydrate: jest.fn().mockResolvedValue(undefined),
    hydrated: true,
  };

  beforeEach(() => {
    (initializeDatabase as jest.Mock).mockResolvedValue(undefined);
    mockUseSegments.mockReturnValue([]);
    (useSavedGearStore as unknown as jest.Mock).mockImplementation((selector: (state: object) => unknown) =>
      selector(savedGearState),
    );
    (useAppPreferencesStore as unknown as jest.Mock).mockImplementation((selector: (state: object) => unknown) =>
      selector(appPreferencesState),
    );
    (useProviderGearLinkStore as unknown as jest.Mock).mockImplementation((selector: (state: object) => unknown) =>
      selector(providerGearLinkState),
    );
    (useStravaConnectionStore as unknown as jest.Mock).mockImplementation((selector: (state: object) => unknown) =>
      selector(stravaConnectionState),
    );
    (useAppleHealthConnectionStore as unknown as jest.Mock).mockImplementation((selector: (state: object) => unknown) =>
      selector(appleHealthConnectionState),
    );
    (useUserProfileStore as unknown as jest.Mock).mockImplementation((selector: (state: object) => unknown) =>
      selector(userProfileState),
    );
  });

  it('uses the Polish locale even before local storage opens', async () => {
    jest.mocked(initializeDatabase).mockReturnValueOnce(new Promise(() => {}));
    const previous = process.env.EXPO_PUBLIC_DEMO_LANGUAGE;
    process.env.EXPO_PUBLIC_DEMO_LANGUAGE = 'pl';
    try {
      await render(<RootLayout />);
      expect(screen.getByText('Uruchamianie Omni Bike')).toBeTruthy();
    } finally {
      if (previous === undefined) {
        delete process.env.EXPO_PUBLIC_DEMO_LANGUAGE;
      } else {
        process.env.EXPO_PUBLIC_DEMO_LANGUAGE = previous;
      }
    }
  });

  it('starts from onboarding for first launch users', async () => {
    appPreferencesState.onboardingCompleted = false;
    mockUseSegments.mockReturnValue([]);

    await render(<RootLayout />);

    await waitFor(() => {
      expect(screen.getByText('Redirect:/onboarding')).toBeTruthy();
      expect(mockRedirect).toHaveBeenCalledWith('/onboarding');
    });
  });

  it('redirects completed users away from onboarding', async () => {
    appPreferencesState.onboardingCompleted = true;
    mockUseSegments.mockReturnValue(['onboarding']);

    await render(<RootLayout />);

    await waitFor(() => {
      expect(screen.getByText('Redirect:/')).toBeTruthy();
      expect(mockRedirect).toHaveBeenCalledWith('/');
    });
  });
});
