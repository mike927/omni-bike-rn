import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// A pending read is distinct from permission to autoplay a demo.
export function useReduceMotion({ reduceOnError = false } = {}): boolean | null {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let needsInitialValue = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      needsInitialValue = false;
      setReduceMotion(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => reduceOnError)
      .then((enabled) => {
        if (needsInitialValue) {
          setReduceMotion(enabled);
        }
      });

    return () => {
      needsInitialValue = false;
      subscription.remove();
    };
  }, [reduceOnError]);

  return reduceMotion;
}
