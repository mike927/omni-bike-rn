import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let needsInitialValue = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      needsInitialValue = false;
      setReduceMotion(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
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
