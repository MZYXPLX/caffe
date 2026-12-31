// What a refused change to your page says (7.23, 7.25), from the server's word.
import { failedText } from './connection';

/** For every text that strangers read. The server does not say which word it was. */
export const WORDS_REFUSED = 'A word here is not allowed on Commotion. Change it and try again.';

/** For an answer on a page, and for a name. */
export const CONTACT_REFUSED = 'Leave out phone numbers and links';

export function pageRefusal(reason: string): string {
  switch (reason) {
    case 'contact':
      return CONTACT_REFUSED;
    case 'words':
      return WORDS_REFUSED;
    case 'suspended':
      return 'The Commotion team has stopped your hangouts, photos and messages.';
    case 'three_prompts':
      return 'Your page has three prompts already.';
    case 'six_photos':
      return 'Your page has six photos already.';
    case 'pile_full':
      return 'That pile has three photos already.';
    case 'changed':
      return 'Your page changed in the meantime. Try again.';
    case 'removed':
      return 'The Commotion team removed this photo.';
    default:
      return failedText('Could not save. Try again.');
  }
}
