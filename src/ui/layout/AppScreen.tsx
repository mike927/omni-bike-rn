import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { noir, noirLayout, noirTypography } from '../theme';

interface AppScreenProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly children: ReactNode;
}

export function AppScreen({ title, subtitle, children }: AppScreenProps) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        <View style={styles.body}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: noir.bg,
  },
  content: {
    paddingHorizontal: noirLayout.screenGutter,
    paddingTop: 16,
    paddingBottom: 32,
    gap: 20,
  },
  header: {
    gap: 6,
  },
  title: noirTypography.title,
  subtitle: noirTypography.subtitle,
  body: {
    gap: 16,
  },
});
