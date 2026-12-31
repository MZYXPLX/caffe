// The field being written in, on a page or a sheet that scrolls: in view above the keyboard, and with a
// keyboard in the first place. AboveKeyboard.tsx makes the page end above it.
import { useCallback, useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import { Keyboard, Platform, TextInput, type ScrollView } from 'react-native';
import { KeyboardController, KeyboardEvents } from 'react-native-keyboard-controller';

import { space } from '../theme';

type Page = RefObject<ComponentRef<typeof ScrollView> | null>;

/** Three frames: the last step of the keyboard has reached the page. */
const SETTLES_MS = 50;

/** The field being written in, when it is on this page. Those behind it hear the keyboard too. */
function fieldOn(page: ComponentRef<typeof ScrollView>) {
  const field = TextInput.State.currentlyFocusedInput();
  if (!field) return null;
  const { contains } = page as { contains?: (other: object) => boolean };
  return !contains || contains.call(page, field) ? field : null;
}

/**
 * The field being written in comes back into view, with room under it. Android moves it just into view
 * by itself, right against the keyboard, and that may come before or after this: so where the page goes
 * is told by the field's place in it, never by how far it has scrolled.
 *
 * What it gives goes to the page's onLayout.
 */
export function useFieldInView(scroll: Page) {
  const resized = useRef<() => void>(undefined);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const bring = () => {
      const page = scroll.current;
      const field = page && fieldOn(page);
      const inner = page?.getInnerViewRef();
      if (!page || !field || !inner) return;
      page.measureInWindow((_x, top, _w, height) =>
        inner.measureInWindow((_ix, start) =>
          field.measureInWindow((_fx, fieldTop, _fw, fieldHeight) => {
            const at = fieldTop - start;
            // A field taller than the room there is shows its top.
            const y = Math.min(at + fieldHeight + space[4] - height, at - space[4]);
            if (y > top - start) page.scrollTo({ y, animated: true });
          }),
        ),
      );
    };
    if (Platform.OS === 'ios') {
      const open = Keyboard.addListener('keyboardDidShow', bring);
      return () => open.remove();
    }
    // On Android the library says it, as Android says nothing in a Modal, and nothing when another
    // field is tapped while the keyboard is open. A slow phone draws the shorter page only after that.
    let later: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(later);
      later = setTimeout(bring, SETTLES_MS);
    };
    resized.current = () => {
      if (KeyboardController.isVisible()) soon();
    };
    const open = KeyboardEvents.addListener('keyboardDidShow', soon);
    return () => {
      clearTimeout(later);
      resized.current = undefined;
      open.remove();
    };
  }, [scroll]);
  return useCallback(() => resized.current?.(), []);
}

/**
 * For a sheet's onShow. Android gives no keyboard to a field in a window that is still coming in: a
 * sheet that opens with its field ready asks again once it is there.
 */
export function useKeyboardOnShow(scroll: Page) {
  const later = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(later.current), []);
  return useCallback(() => {
    if (Platform.OS !== 'android') return;
    clearTimeout(later.current);
    later.current = setTimeout(() => {
      const field = scroll.current && fieldOn(scroll.current);
      if (!field || KeyboardController.isVisible()) return;
      field.blur();
      field.focus();
    }, SETTLES_MS);
  }, [scroll]);
}
