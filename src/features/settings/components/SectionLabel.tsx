import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { noir } from '../../../ui/theme';

export function SectionLabel({ title }: { readonly title: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  title: { color: noir.ink, fontSize: 14, fontWeight: '700' },
});
