// What a host sends to people about an event: the words the event's page shares, and the community's invite
// link where it has one, which leads to the store first without the app.
import { Share } from 'react-native';

import type { EventCard } from '../../data';
import { whenLine } from '../communities/format';

/** Never the time or the café: whoever it is sent to may not see them. */
export const shareText = (
  event: Pick<EventCard, 'title' | 'startsAt' | 'endsAt'>,
  community: { name: string },
  city: string,
  link: string | null = null,
): string =>
  [
    `${event.title}, ${community.name}. ${whenLine({ ...event, dayOnly: true })}${city ? `, ${city}` : ''}. On Commotion.`,
    link,
  ]
    .filter(Boolean)
    .join(' ');

export const shareEvent = (...what: Parameters<typeof shareText>): void =>
  void Share.share({ message: shareText(...what) }).catch(() => {});
