import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { BikeGlyph } from '../../../ui/components/BikeGlyph';
import { noir, noirLayout, noirSurface, noirTint, noirTypography } from '../../../ui/theme';

interface ProviderBikeRowProps {
  readonly name: string;
  readonly meta: string;
  readonly selected: boolean;
  readonly isMatch: boolean;
  readonly onPress: () => void;
}

export function ProviderBikeRow({ name, meta, selected, isMatch, onPress }: ProviderBikeRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${meta}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, selected && styles.rowSelected, pressed && styles.rowPressed]}>
      {selected ? <View style={styles.accentBar} /> : null}
      <View style={[styles.iconTile, selected && styles.iconTileSelected]}>
        <BikeGlyph color={selected ? noir.indigoSoft : noir.ink3} size={22} />
      </View>
      <View style={styles.body}>
        <Text style={[styles.name, selected && styles.nameSelected]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.meta} numberOfLines={2}>
          {meta}
        </Text>
      </View>
      {isMatch ? (
        <View style={styles.matchPill}>
          <Text style={styles.matchPillLabel}>Possible match</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    ...noirSurface.panel,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 12,
    paddingHorizontal: 14,
    overflow: 'hidden',
  },
  rowSelected: {
    ...noirSurface.selected,
    paddingLeft: 18,
  },
  rowPressed: { opacity: 0.82 },
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: noir.indigo,
  },
  iconTile: {
    width: 40,
    height: 40,
    ...noirSurface.icon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconTileSelected: {
    backgroundColor: noirTint.indigoStrong,
  },
  body: { flex: 1, gap: 3 },
  name: noirTypography.rowTitle,
  nameSelected: { color: noir.indigoText },
  meta: { color: noir.ink3, fontSize: 12.5, lineHeight: 17 },
  matchPill: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: noirLayout.pillRadius,
    backgroundColor: noirTint.mint,
  },
  matchPillLabel: { color: noir.mintSoft, fontSize: 11.5, fontWeight: '700' },
});
