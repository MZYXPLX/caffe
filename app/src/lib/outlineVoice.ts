// What a screen reader hears while a screen loads: "Loading Home" once, however many grey shapes are
// drawn, and "Home loaded" when the content is in their place. Nothing when the read failed (that
// screen speaks for itself) or when the person has left.
import { AccessibilityInfo } from 'react-native';

/** One outline can make way for another of the same screen: this long apart, they are one. */
const HANDOVER_MS = 100;

const showing = new Map<string, number>();
let last: { name: string; at: number } | null = null;
let ready: ReturnType<typeof setTimeout> | null = null;

const hush = () => {
  if (ready) clearTimeout(ready);
  ready = null;
};

/** Whether the grey shapes of this screen are up, or were until just now. */
export const wasShowing = (name: string): boolean =>
  showing.has(name) || (last?.name === name && Date.now() - last.at < HANDOVER_MS);

/** An outline shows. Call what comes back when it goes; `stays` says whether its screen still shows. */
export function outlineShown(name: string, stays: () => boolean): () => void {
  hush();
  if (!wasShowing(name)) AccessibilityInfo.announceForAccessibility(`Loading ${name}`);
  showing.set(name, (showing.get(name) ?? 0) + 1);
  return () => {
    const left = (showing.get(name) ?? 1) - 1;
    if (left > 0) return void showing.set(name, left);
    showing.delete(name);
    last = { name, at: Date.now() };
    if (!stays()) return;
    hush();
    ready = setTimeout(() => {
      ready = null;
      AccessibilityInfo.announceForAccessibility(
        `${name.charAt(0).toUpperCase()}${name.slice(1)} loaded`,
      );
    }, HANDOVER_MS);
  };
}

/** The screen came with an error and not its content: it is not said to have loaded. */
export const loadFailed = hush;
