import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { noirTypography } from '../../../ui/theme';

export interface SettingsHeaderProps {
  readonly title: string;
  readonly subtitle: string;
}

export function SettingsHeader({ title, subtitle }: SettingsHeaderProps) {
  return (
    <View style={styles.header}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 4, paddingTop: 10, paddingBottom: 4, gap: 9 },
  title: noirTypography.title,
  subtitle: { ...noirTypography.subtitle, maxWidth: 320 },
});
