import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { gearSelectionLabel } from '../gearSelectionLabel';
import { noir, noirSurface, noirTypography } from '../theme';
import { Text } from './Text';

interface GearIdentityProps {
  readonly icon: keyof typeof Ionicons.glyphMap;
  readonly name: string;
  readonly kind: string;
  readonly selected?: boolean;
}

export function GearIdentity({ icon, name, kind, selected }: GearIdentityProps) {
  const isMuted = selected === false;

  return (
    <>
      <View style={[styles.iconTile, isMuted && styles.iconTileMuted]}>
        <Ionicons name={icon} size={22} color={isMuted ? noir.ink3 : noir.indigoSoft} />
      </View>
      <View style={styles.meta}>
        <Text style={[styles.name, isMuted && styles.nameMuted, selected && styles.nameSelected]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.kind}>{gearSelectionLabel(kind, selected)}</Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  iconTile: noirSurface.iconTile,
  iconTileMuted: { backgroundColor: noir.iconSurfaceMuted },
  meta: { flex: 1, minWidth: 0 },
  name: { ...noirTypography.rowTitle, letterSpacing: -0.1 },
  nameMuted: { color: noir.ink3 },
  nameSelected: { color: noir.indigoText },
  kind: { color: noir.ink3, fontSize: 12.5, marginTop: 2 },
});
