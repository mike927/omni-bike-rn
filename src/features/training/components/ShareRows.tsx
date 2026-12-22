import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionButton } from '../../../ui/components/ActionButton';
import { Text } from '../../../ui/components/Text';
import { noir, noirSurface } from '../../../ui/theme';
import type { ShareRowView } from '../screens/shareRowModel';

export interface ShareRowItem {
  readonly key: string;
  readonly name: string;
  /** The provider glyph, already coloured. */
  readonly icon: ReactNode;
  readonly view: ShareRowView;
  readonly onPress: () => void | Promise<void>;
}

const TONE_COLOR: Record<ShareRowView['tone'], string> = {
  muted: noir.ink3,
  done: noir.mintSoft,
  attention: noir.dangerSoft,
};

/** Where the ride can go next, one row per provider in one panel split by hairlines. */
export function ShareRows({ rows }: { readonly rows: readonly ShareRowItem[] }) {
  return (
    <View style={styles.panel}>
      {rows.map((row, index) => (
        <View key={row.key} style={[styles.row, index > 0 && styles.divider]} testID={`share-${row.key}`}>
          <View style={styles.icon}>{row.icon}</View>
          <View style={styles.meta}>
            <Text style={styles.name} numberOfLines={1}>
              {row.name}
            </Text>
            <Text style={[styles.status, { color: TONE_COLOR[row.view.tone] }]}>{row.view.status}</Text>
          </View>
          {row.view.action ? (
            <ActionButton
              scheme="noir"
              variant="ghost"
              size="sm"
              label={row.view.action.label}
              accessibilityLabel={row.view.action.accessibilityLabel}
              disabled={row.view.action.disabled}
              onPress={row.onPress}
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: noirSurface.panel,
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  divider: { borderTopWidth: 1, borderTopColor: noir.hairline },
  icon: {
    ...noirSurface.icon,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1, minWidth: 0 },
  name: { color: noir.ink, fontSize: 15, fontWeight: '700' },
  status: { fontSize: 12.5, marginTop: 2 },
});
