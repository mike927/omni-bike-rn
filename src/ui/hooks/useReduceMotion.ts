import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReduceMotion(): boolean {
  return useReduceMotionSetting() ?? false;
}

export function useReduceMotionSetting(): boolean | null {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let needsInitialValue = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      needsInitialValue = false;
      setReduceMotion(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((enabled) => {
        if (needsInitialValue) {
          setReduceMotion(enabled);
        }
      });

    return () => {
      needsInitialValue = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}
