// An event page as somebody has it who may see all of it: a test that expects one fails here if not.
import type { EventPage, LockedEvent } from '../src/data';

export function wholeEvent(page: EventPage | LockedEvent | null): EventPage {
  if (!page || page.locked) throw new Error(page ? 'the event is locked' : 'there is no event');
  return page;
}
