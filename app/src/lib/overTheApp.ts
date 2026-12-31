// What the phone opens over the app: its photos, its camera, the share sheet, a web page. Tapped
// twice quickly each would open twice, one over the other.
import { Share, type ShareContent } from 'react-native';

/** For what Android calls "shared" or "opened" as it only starts to open: its answer is too early. */
export const COMING_MS = 1000;
/** The first one gave no answer: the button works again all the same. */
const AT_MOST_MS = 5000;

/**
 * `open`, once: asked for again with the same things while the first is still coming, it opens
 * nothing and the answer is `instead`, as if the person had closed it. `coming`: how long it is
 * still coming after its own answer.
 */
export function openedOnce<Asked extends unknown[], Answer, Instead>(
  open: (...asked: Asked) => Promise<Answer>,
  instead: Instead,
  coming = 0,
): (...asked: Asked) => Promise<Answer | Instead> {
  let last: { asked: string; at: number; waiting: boolean } | null = null;
  return async (...asked) => {
    const now = Date.now();
    const same = JSON.stringify(asked);
    const since = last?.asked === same ? now - last.at : Infinity;
    if (since >= 0 && since < (last?.waiting ? AT_MOST_MS : coming)) return instead;
    const mine = { asked: same, at: now, waiting: true };
    last = mine;
    try {
      return await open(...asked);
    } finally {
      mine.waiting = false;
    }
  };
}

/** The phone's share sheet. */
export const openShare = openedOnce(
  async (what: ShareContent) => {
    await Share.share(what);
  },
  undefined,
  COMING_MS,
);
