import { DarkTheme, Redirect, Stack, ThemeProvider, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { Text } from '../src/ui/components/Text';

import { useDrizzleStudio } from 'expo-drizzle-studio-plugin';
import { getSQLiteDatabase } from '../src/services/db/database';
import { useAppInitialization } from '../src/bootstrap/useAppInitialization';
import { ActionButton } from '../src/ui/components/ActionButton';
import { AppScreen } from '../src/ui/layout/AppScreen';
import { noir, noirFont } from '../src/ui/theme';
// Expo Router renders the route module's `ErrorBoundary` export around the
// whole app tree, so a screen-level render error shows a recoverable fallback
// instead of white-screening the app.
export { AppErrorBoundary as ErrorBoundary } from '../src/ui/components/AppErrorBoundary';

const navigationTheme: typeof DarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: noir.indigoText,
    background: noir.bg,
    card: noir.bg,
    text: noir.ink,
    border: noir.hairline,
    notification: noir.dangerSoft,
  },
  // Native headers and back titles drawn by the navigator use the app's typeface too.
  fonts: {
    regular: { fontFamily: noirFont.family, fontWeight: '400' },
    medium: { fontFamily: noirFont.family, fontWeight: '500' },
    bold: { fontFamily: noirFont.family, fontWeight: '700' },
    heavy: { fontFamily: noirFont.family, fontWeight: '800' },
  },
};

const ONBOARDING_ROUTE_SEGMENTS: ReadonlySet<string> = new Set([
  'onboarding',
  'onboarding-gear-setup',
  'onboarding-hr',
  'onboarding-profile',
]);

export function getOnboardingGateRedirect(segments: readonly string[], onboardingCompleted: boolean): string | null {
  const segment = segments[0] ?? '';
  const isOnboardingSegment = ONBOARDING_ROUTE_SEGMENTS.has(segment);

  if (!onboardingCompleted && !isOnboardingSegment) {
    return '/onboarding';
  }

  if (onboardingCompleted && segment === 'onboarding') {
    return '/';
  }

  return null;
}

export default function RootLayout() {
  const segments = useSegments();

  if (__DEV__) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useDrizzleStudio(getSQLiteDatabase());
  }

  const init = useAppInitialization();

  if (init.phase === 'error') {
    return (
      <>
        <StatusBar style="light" />
        <AppScreen title="Unable to open local data" subtitle="Workout storage could not be initialized.">
          <View style={styles.errorState}>
            <Text style={styles.errorBody}>
              Retry to initialize local storage again. If this keeps failing, restart the app and try once more.
            </Text>
            <ActionButton label="Retry" onPress={init.retry} scheme="noir" />
          </View>
        </AppScreen>
      </>
    );
  }

  if (init.phase === 'loading') {
    return (
      <>
        <StatusBar style="light" />
        <AppScreen title="Opening Omni Bike" subtitle="Preparing your local data and saved preferences.">
          <View style={styles.loadingState}>
            <Text style={styles.loadingBody}>Loading app state...</Text>
          </View>
        </AppScreen>
      </>
    );
  }

  const onboardingRedirect = getOnboardingGateRedirect(segments, init.onboardingCompleted);

  if (onboardingRedirect) {
    return (
      <>
        <StatusBar style="light" />
        <Redirect href={onboardingRedirect} />
      </>
    );
  }

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerTintColor: noir.ink,
          headerShadowVisible: false,
          // Unified back control across all pushed screens: chevron only, no
          // route-name/group label (e.g. avoids a raw "(tabs)" back title).
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: {
            backgroundColor: noir.bg,
          },
        }}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="training" options={{ headerShown: false }} />
        <Stack.Screen name="summary" options={{ headerShown: false }} />
        <Stack.Screen name="gear-setup" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding-gear-setup" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="onboarding-profile" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="onboarding-hr" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="provider-gear-link" options={{ headerShown: false }} />
        <Stack.Screen name="user-profile" options={{ headerShown: false }} />
        <Stack.Screen name="localhost/oauth/callback" options={{ headerShown: false }} />
      </Stack>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  errorState: {
    gap: 16,
  },
  loadingState: {
    gap: 16,
  },
  errorBody: {
    color: noir.ink2,
    fontSize: 15,
    lineHeight: 22,
  },
  loadingBody: {
    color: noir.ink2,
    fontSize: 15,
    lineHeight: 22,
  },
});
