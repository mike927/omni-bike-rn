import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { noir, noirLayout, noirTypography } from '../theme';

interface AppScreenProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly children: ReactNode;
  readonly contentContainerStyle?: StyleProp<ViewStyle>;
  readonly noScroll?: boolean;
}

export function AppScreen({ title, subtitle, children, contentContainerStyle, noScroll }: AppScreenProps) {
  const contentNode = (
    <>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      <View style={[styles.body, noScroll && styles.bodyFlex]}>{children}</View>
    </>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      {noScroll ? (
        <View style={[styles.content, styles.noScrollContainer, contentContainerStyle]}>{contentNode}</View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, contentContainerStyle]}
          showsVerticalScrollIndicator={false}>
          {contentNode}
        </ScrollView>
      )}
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
  bodyFlex: {
    flex: 1,
  },
  noScrollContainer: {
    flex: 1,
  },
});
