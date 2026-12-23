import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { noir, noirPillTones, noirSurface, noirTypography } from '../../../ui/theme';

interface IntegrationRowProps {
  readonly icon: React.ReactNode;
  readonly name: string;
  readonly statusLabel: string;
  readonly connected: boolean;
  /** The rider has a step to take (the `action` tone); wins over `connected`. */
  readonly needsAction?: boolean;
  readonly unavailable?: boolean;
  readonly action: React.ReactNode;
  readonly children?: React.ReactNode;
}

export function IntegrationRow({
  icon,
  name,
  statusLabel,
  connected,
  needsAction = false,
  unavailable = false,
  action,
  children,
}: IntegrationRowProps) {
  const row = (
    <View style={styles.row}>
      <View style={styles.iconTile}>{icon}</View>
      <View style={styles.meta}>
        <Text style={[styles.name, unavailable && styles.unavailableName]}>{name}</Text>
        <Text style={[styles.status, { color: statusColor(connected, needsAction) }]}>{statusLabel}</Text>
      </View>
      <View>{action}</View>
    </View>
  );

  return (
    <View style={styles.card}>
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
  card: noirSurface.rowPanel,
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  iconTile: noirSurface.iconTile,
  meta: { flex: 1, minWidth: 0 },
  name: noirTypography.rowTitle,
  unavailableName: { color: noir.ink3 },
  status: { fontSize: 12.5, fontWeight: '600', marginTop: 2 },
  hairline: { height: 1, backgroundColor: noir.hairline, marginTop: 14 },
  childrenWrapper: { marginTop: 14 },
});
