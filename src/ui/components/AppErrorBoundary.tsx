import { useTranslation } from 'react-i18next';
import type { ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';

import { AppScreen } from './AppScreen';
import { noir } from '../theme';
import { ActionButton } from './ActionButton';

/**
 * App-wide fallback rendered by Expo Router when a route subtree throws during
 * render or a synchronous effect. Exported as `ErrorBoundary` from
 * app/_layout.tsx so it wraps every screen — without it, a single uncaught
 * render error white-screens the entire app with no way to recover.
 */
export function AppErrorBoundary({ error, retry }: Readonly<ErrorBoundaryProps>) {
  const { t } = useTranslation();
  return (
    <>
      <StatusBar style="light" />
      <AppScreen title={t('app.errorTitle')} subtitle={t('app.errorSubtitle')}>
        <View style={styles.body}>
          <Text style={styles.message}>{t('app.errorBody')}</Text>
          {__DEV__ ? <Text style={styles.devDetail}>{error.message}</Text> : null}
          <ActionButton label={t('app.tryAgain')} onPress={retry} />
        </View>
      </AppScreen>
    </>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: 16,
  },
  message: {
    color: noir.ink2,
    fontSize: 15,
    lineHeight: 22,
  },
  devDetail: {
    color: noir.dangerSoft,
    fontSize: 13,
    lineHeight: 18,
  },
});
