import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, BackHandler, StyleSheet } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { useAppPreferencesStore } from '../../../store/appPreferencesStore';
import { useAppleHealthConnection } from '../../integrations/hooks/useAppleHealthConnection';
import { OnboardingChecklist } from '../components/OnboardingChecklist';
import { OnboardingWelcome } from '../components/OnboardingWelcome';
import { useOnboardingRows } from '../hooks/useOnboardingRows';
import type { OnboardingRowId } from './onboardingViewModel';

const styles = StyleSheet.create({ fill: { flex: 1 } });

type Step = 'welcome' | 'checklist';

export function OnboardingScreen() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const completeOnboarding = useAppPreferencesStore((state) => state.completeOnboarding);
  const { sections, ready, total, watchSupported } = useOnboardingRows();
  const { connect: connectAppleHealth, isLoading: appleHealthLoading } = useAppleHealthConnection();
  const [step, setStep] = useState<Step>('welcome');

  // Focus-scoped: a setup modal pushed over the checklist must get hardware back itself.
  useFocusEffect(
    useCallback(() => {
      if (step !== 'checklist') {
        return;
      }
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        setStep('welcome');
        return true;
      });
      return () => subscription.remove();
    }, [step]),
  );

  const handleRowPress = async (id: OnboardingRowId) => {
    switch (id) {
      case 'bike':
        router.push('/onboarding-gear-setup?target=bike');
        return;
      case 'hr':
        router.push(watchSupported ? '/onboarding-hr' : '/onboarding-gear-setup?target=hr');
        return;
      case 'profile':
        router.push('/onboarding-profile');
        return;
      case 'health': {
        if (appleHealthLoading) {
          return;
        }
        const connection = await connectAppleHealth();
        if (!connection.success) {
          Alert.alert('Connection Failed', connection.errorMessage ?? 'Could not connect to Apple Health.');
        } else if (connection.recoveryMessage) {
          Alert.alert('Apple Health Access', connection.recoveryMessage);
        }
        return;
      }
    }
  };

  const handleContinue = async () => {
    await completeOnboarding();
    router.replace('/');
  };

  const entering = reduceMotion ? undefined : FadeIn.duration(250);

  return step === 'welcome' ? (
    <Animated.View key="welcome" entering={entering} style={styles.fill}>
      <OnboardingWelcome onStart={() => setStep('checklist')} />
    </Animated.View>
  ) : (
    <Animated.View key="checklist" entering={entering} style={styles.fill}>
      <OnboardingChecklist
        sections={sections}
        ready={ready}
        healthBusy={appleHealthLoading}
        total={total}
        onBack={() => setStep('welcome')}
        onRowPress={(id) => void handleRowPress(id)}
        onContinue={() => void handleContinue()}
      />
    </Animated.View>
  );
}
