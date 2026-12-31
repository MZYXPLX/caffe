// The outline of every screen that waits for data, beside the same screen loaded, so the two can be
// compared (18.7). A pair is one board of its own page: as it is, and on a first open that takes three
// seconds, where what loads lands in its outline.
import { LEADERBOARD_SHOWN } from '../../../lib/firstVersion';
import { chatEngine } from '../../chats/held';
import { setConnection } from '../connection';
import { board, fresh, none, type Board, type BoardSection } from './kit';

/** What to call the pair, what is said while it loads, and the board of the loaded screen. */
export type OutlinePair = { name: string; says: string; of: string };

const pair = (name: string, says: string, of: string): OutlinePair => ({ name, says, of });

/** Their boards are there with the leaderboard only (boards/index.ts). */
const LEADERBOARD_PAIRS: Record<string, OutlinePair[]> = {
  '(tabs)/leaderboard/index': [
    pair('Leaderboard, people', 'the leaderboard', '11.1 Leaderboard, people'),
    pair('Challenges', 'your challenges', '11.3 Challenges'),
  ],
  '(tabs)/leaderboard/challenge/[id]': [
    pair('One challenge', 'the challenge', '11.4 One challenge'),
  ],
  '(tabs)/leaderboard/seasons': [pair('Past seasons', 'your past seasons', '11.5 Past seasons')],
  'leaderboard/result/[id]': [pair('Season result', 'your season', '11.6 The season is over')],
};

export const OUTLINE_PAIRS: Record<string, OutlinePair[]> = {
  '(tabs)/home': [pair('Home', 'Home', '7.35 Home, an ordinary evening')],
  '(tabs)/explore/index': [
    pair('Explore map', 'the map', '5.1 Explore, the map'),
    pair('Café sheet at its peek', 'the café', '5.3 Explore, café sheet at peek'),
  ],
  '(tabs)/explore/list': [
    pair('Café list', 'the cafés', '8.7 Café list, nearest first'),
    pair('Search', 'what you can search', '8.8 Search, an area ("Gulb")'),
  ],
  '(tabs)/explore/cafe/[id]': [pair('Café page', 'the café', '8.6 Full café page')],
  '(tabs)/explore/reviews/[id]': [
    pair('All reviews', 'the reviews', '8.10 All reviews, after a visit'),
  ],
  '(tabs)/wallet/index': [pair('Wallet', 'your punch cards', '10.1 Wallet, all punch cards')],
  '(tabs)/wallet/[cafe]/index': [pair('Card', 'your card', '10.3 Card, Grove Coffee')],
  '(tabs)/wallet/[cafe]/reward': [
    pair('Reward', 'your reward', '10.4 Reward ready, card full today'),
  ],
  'check-in': [pair('Show my card', 'your code', '9.1 Show my card')],
  redeem: [pair('Redeem', 'your reward', '10.5 Redeem at Grove')],
  '(tabs)/communities/index': [pair('Communities tab', 'communities', '12.1 Communities tab')],
  '(tabs)/communities/[id]/index': [pair('Community page', 'the community', '12.3 Community page')],
  '(tabs)/communities/most-visited': [
    pair('Most visited', 'the most visited communities', '12.24 Most visited this month'),
  ],
  'communities/event/[id]': [pair('Event page', 'the event', '12.6 Event page')],
  'communities/ticket/[id]': [pair('Your ticket', 'your ticket', '11.1 Your ticket')],
  'communities/pay/[id]': [pair('Your payment', 'your payment', 'P2 Your payment, a place held')],
  'communities/[id]/settings': [
    pair('Settings for one community', 'your settings', '12.9 Your settings for one community'),
  ],
  'communities/report': [
    pair('Report a community', 'the report', '12.11 Report a community or event'),
  ],
  'communities/submit': [
    pair(
      'Submit your community',
      'your community',
      '12.17 Submit your community: empty, or your draft',
    ),
  ],
  'communities/request': [pair('Your request', 'your request', '12.20 Your request')],
  'organiser/[communityId]/index': [pair('Your events', 'your events', '13.6 Your events')],
  'organiser/[communityId]/edit': [pair('Edit the page', 'your page', '13.2 Edit the page')],
  'organiser/[communityId]/announce': [
    pair('Write an announcement', 'your announcement', '13.3 Write an announcement'),
  ],
  'organiser/[communityId]/post': [
    pair('Post an event', 'your new event', '13.5 Post an event, at a café with a card'),
  ],
  'organiser/[communityId]/event/[eventId]/index': [
    pair('Manage one event', 'your event', '13.18 Manage one event'),
  ],
  'organiser/[communityId]/event/[eventId]/change': [
    pair('Change an event', 'the event details', '13.8 Change an event'),
  ],
  'organiser/[communityId]/event/[eventId]/scan': [
    pair('The scanner', 'the scanner', '11.4 The scanner'),
  ],
  'organiser/[communityId]/event/[eventId]/mark': [
    pair('Marking by hand', 'your guests', '11.7 Marking by hand'),
  ],
  'organiser/[communityId]/event/[eventId]/price': [
    pair('The price of an event', 'the price', 'P16 The price of an event'),
  ],
  'organiser/[communityId]/event/[eventId]/payments': [
    pair('Payments at an event', 'payments', 'P18 Payments'),
  ],
  'organiser/[communityId]/event/[eventId]/requests': [
    pair('Approve people', 'who wants to join', '13.10 Approve people'),
  ],
  'owner/[cafeId]/index': [pair('Manage café', 'Manage café', '14.1 Manage café')],
  'owner/[cafeId]/request/[eventId]': [pair('Event request', 'the request', '14.3 Event request')],
  'owner/[cafeId]/reviews/index': [
    pair("Your café's reviews", 'your reviews', "14.4 Your café's reviews"),
  ],
  'owner/[cafeId]/reviews/[reviewId]/reply': [
    pair('Reply to a review', 'the review', '14.5 Reply to a review'),
  ],
  'owner/[cafeId]/reviews/[reviewId]/report': [
    pair('Report a review, as the owner', 'the review to report', '14.6 Report a review'),
  ],
  'owner/[cafeId]/counter': [
    pair('Counter phone', 'the counter phone', '15.1 Counter phone, the owner makes a code'),
  ],
  'owner/[cafeId]/look': [pair('Icon and colour', "the café's look", '14.8 Icon and colour')],
  '(tabs)/hangouts': [pair('Hangouts tab', 'hangouts', '21.1 Hangouts tab, none of your own')],
  ...(LEADERBOARD_SHOWN ? LEADERBOARD_PAIRS : {}),
  profile: [pair('Settings', 'your settings', '7.3 Settings')],
  notifications: [pair('Notifications', 'your notifications', '7.8 Notifications')],
  'profile/blocked': [pair('People you blocked', 'who you blocked', '7.17 People you blocked')],
  'profile/delete/index': [
    pair('Delete account', 'what you have', '7.5 Delete account, what goes'),
  ],
  'person/[id]/index': [pair('Person page', 'the page', '7.12 Person page')],
  'person/[id]/report': [pair('Report a person', 'the report', '7.20 Report a person or a photo')],
  'profile/delete/confirm': [
    pair(
      'Delete account, make sure it is you',
      'which sign-in to use',
      '7.6 Delete account, make sure it is you',
    ),
  ],
  'profile/sign-ins': [
    pair('Add another sign-in', 'how you sign in', '7.3 Settings, add another sign-in'),
  ],
  'profile/page/index': [pair('Your page', 'your page', '7.22 Your page, as others see it')],
  'profile/page/edit': [pair('Edit your page', 'your page', '7.23 Edit your page')],
  'profile/page/prompt': [pair('Pick a prompt', 'the prompts', '7.24 Pick a prompt')],
  'profile/page/answer': [pair('Your answer', 'your answer', '7.25 Your answer')],
  'hangouts/now': [pair('Your hangout is on', 'your hangout', '21.28 Your hangout is on')],
  'hangouts/start': [pair('Plan a hangout', 'your new hangout', '21.3 Plan a hangout, as a woman')],
  'hangouts/[id]/index': [
    pair('Hangout page', 'the hangout', '21.6 Hangout page'),
    pair('Hangout that is on', 'the hangout that is on', '21.35 On now'),
  ],
  'hangouts/[id]/requests': [pair('Requests', 'who asked to join', '21.11 Requests')],
  'hangouts/[id]/change': [
    pair('Change a hangout', 'your hangout', '21.16 Change a hangout, nobody going'),
  ],
  'hangouts/[id]/report': [
    pair('Report a hangout', 'what you can report', '21.19 Report a hangout'),
  ],
  verify: [pair("Verify it's you", 'your check', 'V1 The offer')],
  'friends/index': [pair('Friends', 'your friends', '7.42 Friends')],
  'friends/code': [pair('My friend code', 'your friend code', '7.43 Your friend code')],
  'chats/index': [pair('Messages', 'your messages', '7.46 Messages')],
  'chats/[id]': [pair('Chat', 'the chat', '7.47 Chat with a friend')],
  'f/[code]': [pair("A friend's code opened", 'your friend', '7.3 A code opened: it asks')],
  'share-punches/[visit]': [pair('Share punches', 'your order', '10.8 Share punches')],
  'write-review/[id]': [pair('Write a review', 'your review', '8.11 Write a review')],
  'report-review/[id]': [pair('Report a review', 'the review to report', '8.12 Report a review')],
  'l/[code]': [pair('One-time link', 'your link', '6.8 One-time link, what it does')],
  counter: [pair('Counter, tap your name', 'the staff list', '15.6 Counter, tap your name')],
};

export const outlineLabel = ({ name }: OutlinePair, loaded = false) =>
  `18.7 ${name}, ${loaded ? 'loaded' : 'its outline'}`;

/** The two boards of each pair, made from the boards there are. */
export function outlineSections(sections: readonly BoardSection[]): BoardSection[] {
  const all = sections.flatMap((section) => section.boards);
  const of = (label: string): Board => {
    const found = all.find((one) => one.label === label);
    if (!found) throw new Error(`No board called ${label}`);
    return found;
  };
  const two = (one: OutlinePair): Board[] => {
    const open = (slow: boolean): Board => ({
      ...board(outlineLabel(one, !slow), none, () => ({ pathname: '/home' })),
      open: async () => {
        const route = await of(one.of).open();
        if (slow) {
          await setConnection('slowFirst');
          // The chats are held outside the screens: they are read again too.
          chatEngine.restart();
        }
        return { ...route, params: { ...route.params, afresh: fresh() } };
      },
    });
    return [open(true), open(false)];
  };
  return [
    {
      title: 'Outlines while a screen loads',
      note: 'Each screen twice: on a first open, where its outline shows for three seconds and the screen lands in it, and loaded.',
      boards: Object.values(OUTLINE_PAIRS).flat().flatMap(two),
    },
  ];
}
