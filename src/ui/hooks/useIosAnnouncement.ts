import { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// Pair it with `accessibilityLiveRegion` on the text itself: live regions exist only on Android.
export function useIosAnnouncement(message: string | null): void {
  useEffect(() => {
    if (message !== null && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [message]);
}
