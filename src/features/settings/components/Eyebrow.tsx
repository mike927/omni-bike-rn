import { StyleSheet } from 'react-native';

import { Text } from '../../../ui/components/Text';
import { noir } from '../../../ui/theme';

export function Eyebrow({ children }: { readonly children: string }) {
  return <Text style={styles.eyebrow}>{children}</Text>;
}

const styles = StyleSheet.create({
  eyebrow: {
    color: noir.ink3,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    paddingHorizontal: 4,
  },
});
