// What reaches the phone: the banner over the screen. Notifications (7.8) read from here too.
import type { Side, World } from '../types';

/** What the in-app banner shows next: a message to any number, or a push or note for the phone. */
export type BannerItem = {
  kind: 'message' | 'push' | 'note';
  id: string;
  /** Who it is from or to: a WhatsApp number, "Commotion", or "Counter". */
  from: { channel: 'whatsapp' | 'sms'; to: string } | 'caffe' | 'counter';
  title: string | null;
  text: string;
  link: string | null;
};

/**
 * The oldest item not yet on the banner of the phone that is showing. The counter phone shows only
 * a sign-in code it asked for (D44): everything for a customer waits until their side is back. The
 * customer's side shows every other simulated message, since the owner holds every customer's
 * phone, and pushes only to the person signed in, as a phone shows its own.
 */
export function nextBanner(world: World, side: Side = world.settings.side): BannerItem | null {
  const userId = world.auth.session?.userId ?? null;
  const customers = side === 'customer';
  const items: (BannerItem & { at: string })[] = [
    ...world.inbox.messages
      .filter((m) => !m.bannered && m.side === side)
      .map((m) => ({
        kind: 'message' as const,
        id: m.id,
        from: { channel: m.channel, to: m.to },
        title: null,
        text: m.text,
        link: m.link,
        at: m.at,
      })),
    ...world.inbox.pushes
      .filter((p) => customers && !p.bannered && p.userId === userId)
      .map((p) => ({
        kind: 'push' as const,
        id: p.id,
        from: 'caffe' as const,
        title: p.title,
        text: p.body,
        link: p.link,
        at: p.at,
      })),
    ...world.inbox.counter
      .filter((n) => customers && !n.bannered)
      .map((n) => ({
        kind: 'note' as const,
        id: n.id,
        from: 'counter' as const,
        title: null,
        text: n.text,
        link: null,
        at: n.at,
      })),
  ];
  items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const first = items[0];
  return first
    ? {
        kind: first.kind,
        id: first.id,
        from: first.from,
        title: first.title,
        text: first.text,
        link: first.link,
      }
    : null;
}
