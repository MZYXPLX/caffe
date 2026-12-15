import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the phone asks for no animation: "Remove animations" on Android, "Reduce motion" on
 * iOS. Null until the phone has answered, so nothing starts moving before then. Animations run
 * with the native driver do not follow the setting by themselves: every one must check this.
 */
export function useReduceMotion(): boolean | null {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    const keep = (value: boolean) => {
      if (active) setReduceMotion(value);
    };
    const changes = AccessibilityInfo.addEventListener('reduceMotionChanged', keep);
    // If the phone will not say, keep still.
    AccessibilityInfo.isReduceMotionEnabled().then(keep, () => keep(true));
    return () => {
      active = false;
      changes.remove();
    };
  }, []);

  return reduceMotion;
}
