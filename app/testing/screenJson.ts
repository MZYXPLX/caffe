// The rendered screen as JSON, as a person would see it. Reanimated keeps a copy of each
// animated view's styles for its test tools; that copy is left out so nothing counts twice.
import { screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

const JEST_COPIES = new Set(['jestAnimatedStyle', 'jestAnimatedProps', 'jestInlineStyle']);

export function screenJson(): string {
  return JSON.stringify(screen.toJSON(), (key, value) =>
    JEST_COPIES.has(key) ? undefined : value,
  );
}

/** How many times a colour is used on the screen. */
export function colourUses(colour: string): number {
  return screenJson().split(colour).length - 1;
}

type Element = { props: Record<string, unknown> };

/**
 * An element's style as drawn now: its own style with Reanimated's animated values on top.
 * Reanimated's `getAnimatedStyle` trips over style entries that are null.
 */
export function drawnStyle(element: Element): Record<string, unknown> {
  const own = StyleSheet.flatten(element.props.style as never) ?? {};
  const animated = (element.props.jestAnimatedStyle as { value?: object } | undefined)?.value;
  return { ...own, ...animated };
}
