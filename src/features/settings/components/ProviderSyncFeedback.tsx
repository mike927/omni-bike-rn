import { StyleSheet, View } from 'react-native';

import { Text } from '../../../ui/components/Text';
import { useIosAnnouncement } from '../../../ui/hooks/useIosAnnouncement';
import { noir } from '../../../ui/theme';
import { deriveSyncFeedback, type ProfileSyncStatus } from '../screens/userProfileViewModel';

interface ProviderSyncFeedbackProps {
  readonly status: ProfileSyncStatus;
  readonly reserveSpace: boolean;
}

export function ProviderSyncFeedback({ status, reserveSpace }: ProviderSyncFeedbackProps) {
  const feedback = deriveSyncFeedback(status);
  const announcement = feedback?.message ?? null;
  useIosAnnouncement(announcement);

  if (feedback === null) {
    return reserveSpace ? <View style={styles.reservedSpace} /> : null;
  }

  return (
    <Text accessibilityLiveRegion="polite" style={[styles.message, styles[feedback.tone]]}>
      {feedback.message}
    </Text>
  );
}

const styles = StyleSheet.create({
  reservedSpace: { minHeight: 20 },
  message: { fontSize: 13, lineHeight: 20 },
  progress: { color: noir.ink2 },
  success: { color: noir.mintSoft, fontWeight: '600' },
  error: { color: noir.dangerSoft, fontWeight: '600' },
});
