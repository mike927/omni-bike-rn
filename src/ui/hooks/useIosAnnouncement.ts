import { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// Pair it with `accessibilityLiveRegion` on the text itself: live regions exist only on Android.
// Queued, because VoiceOver is often still reading the control that caused the message.
export function useIosAnnouncement(message: string | null): void {
  useEffect(() => {
    if (message !== null && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
    }
  }, [message]);
}
