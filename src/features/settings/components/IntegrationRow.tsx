import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { noir, noirPillTones, noirSurface } from '../../../ui/theme';

export interface IntegrationRowProps {
  readonly icon: React.ReactNode;
  readonly name: string;
  readonly statusLabel: string;
  readonly connected: boolean;
  /** The rider has a step to take (the `action` tone); wins over `connected`. */
  readonly needsAction?: boolean;
  readonly unavailable?: boolean;
  readonly action: React.ReactNode;
  readonly brandDotColor?: string;
  readonly children?: React.ReactNode;
  readonly testID?: string;
}

export function IntegrationRow({
  icon,
  name,
  statusLabel,
  connected,
  needsAction = false,
  unavailable = false,
  action,
  brandDotColor,
  children,
  testID,
}: IntegrationRowProps) {
  const row = (
    <View style={styles.row}>
      <View style={styles.iconBox}>{icon}</View>
      <View style={styles.meta}>
        <View style={styles.nameRow}>
          <Text style={[styles.name, unavailable && styles.unavailableName]}>{name}</Text>
          {brandDotColor ? <View style={[styles.brandDot, { backgroundColor: brandDotColor }]} /> : null}
        </View>
        <Text style={[styles.status, { color: statusColor(connected, needsAction) }]}>{statusLabel}</Text>
      </View>
      <View>{action}</View>
    </View>
  );

  return (
    <View style={styles.card} testID={testID}>
      {Boolean(children) ? (
        <>
          {row}
          <View style={styles.hairline} />
          <View style={styles.childrenWrapper}>{children}</View>
        </>
      ) : (
        row
      )}
    </View>
  );
}

function statusColor(connected: boolean, needsAction: boolean): string {
  if (needsAction) {
    return noirPillTones.action.fg;
  }
  return connected ? noir.mintSoft : noir.ink3;
}

const styles = StyleSheet.create({
  card: {
    ...noirSurface.panel,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  iconBox: {
    ...noirSurface.icon,
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { color: noir.ink, flexShrink: 1, fontSize: 15, fontWeight: '700' },
  unavailableName: { color: noir.ink3 },
  brandDot: { width: 7, height: 7, borderRadius: 3.5 },
  status: { fontSize: 12.5, fontWeight: '600', marginTop: 2 },
  hairline: { height: 1, backgroundColor: noir.hairline, marginTop: 14 },
  childrenWrapper: { marginTop: 14 },
});
