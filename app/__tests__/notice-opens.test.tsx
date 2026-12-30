// What a notice opens when the thing it is about is gone by then: used, undone, cancelled, deleted, or not this
// person's any more. Each screen says so; none is an empty page. How a push finds its screen is in
// pushes.test.tsx. The real screens, on the simulated world, where none of these exists.
import { screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import Cafe from '../src/app/(tabs)/explore/cafe/[id]';
import Reviews from '../src/app/(tabs)/explore/reviews/[id]';
import Community from '../src/app/(tabs)/communities/[id]';
import Card from '../src/app/(tabs)/wallet/[cafe]';
import Reward from '../src/app/(tabs)/wallet/[cafe]/reward';
import Chat from '../src/app/chats/[id]';
import Event from '../src/app/communities/event/[id]';
import Payment from '../src/app/communities/pay/[id]';
import Request from '../src/app/communities/request';
import Hangout from '../src/app/hangouts/[id]';
import HangoutRequests from '../src/app/hangouts/[id]/requests';
import Organiser from '../src/app/organiser/[communityId]';
import OrganiserPayments from '../src/app/organiser/[communityId]/event/[eventId]/payments';
import JoinRequests from '../src/app/organiser/[communityId]/event/[eventId]/requests';
import OwnerRequest from '../src/app/owner/[cafeId]/request/[eventId]';
import OwnerReviews from '../src/app/owner/[cafeId]/reviews';
import { noticePath } from '../src/components/account/openNotice';
import { NOT_ORGANISER } from '../src/components/organiser/useOrganiserRoute';
import type { NoticeTarget } from '../src/data';
import { loadWorld } from '../src/data/sim/store';
import { NOT_AVAILABLE } from '../src/lib/hangouts';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn(() => 'dev') }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/lib/auth', () => {
  const auth = { client: null, status: 'signedIn', userId: 'ayesha' };
  return { useAuth: () => auth, useAuthIfAny: () => auth };
});

const app = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/explore/cafe/[id]': Cafe,
  '(tabs)/explore/reviews/[id]': Reviews,
  '(tabs)/communities/[id]/index': Community,
  '(tabs)/wallet/[cafe]/index': Card,
  '(tabs)/wallet/[cafe]/reward': Reward,
  'chats/[id]': Chat,
  'communities/event/[id]': Event,
  'communities/pay/[id]': Payment,
  'communities/request': Request,
  'hangouts/[id]/index': Hangout,
  'hangouts/[id]/requests': HangoutRequests,
  'organiser/[communityId]/index': Organiser,
  'organiser/[communityId]/event/[eventId]/payments': OrganiserPayments,
  'organiser/[communityId]/event/[eventId]/requests': JoinRequests,
  'owner/[cafeId]/request/[eventId]': OwnerRequest,
  'owner/[cafeId]/reviews/index': OwnerReviews,
};

const NONE = 'gone';
/** All but the leaderboard's, which are hidden, and the check of a person, which has a page for every state. */
const GONE: [NoticeTarget, string][] = [
  [{ screen: 'card', cafeId: NONE }, 'You have no card here yet. Your first drink starts one.'],
  [{ screen: 'reward', cafeId: NONE }, 'You have no card here yet. Your first drink starts one.'],
  [{ screen: 'reviews', cafeId: NONE }, 'This café is not on Commotion.'],
  [{ screen: 'cafe', cafeId: NONE }, 'This café is not on Commotion.'],
  [{ screen: 'event', eventId: NONE }, "This event isn't available to you."],
  [{ screen: 'community', communityId: NONE }, 'This community is not available.'],
  [{ screen: 'communityRequest' }, 'You have no request waiting.'],
  [{ screen: 'organiser', communityId: NONE }, NOT_ORGANISER],
  [{ screen: 'joinRequests', communityId: NONE, eventId: NONE }, NOT_ORGANISER],
  [{ screen: 'payment', eventId: NONE }, 'You have no payment for this event.'],
  [{ screen: 'eventPayments', communityId: NONE, eventId: NONE }, NOT_ORGANISER],
  [
    { screen: 'ownerRequest', cafeId: NONE, eventId: NONE },
    'Only the owner of this café can open it.',
  ],
  [{ screen: 'ownerReviews', cafeId: NONE }, "Only the café's owner can open its reviews here."],
  [{ screen: 'chat', chatId: NONE }, 'This chat is not there'],
  [{ screen: 'hangout', hangoutId: NONE }, NOT_AVAILABLE],
];

beforeAll(async () => {
  await loadWorld();
});

it.each(GONE.map(([target, words]) => [target.screen, target, words] as const))(
  '%s says that it is not there',
  async (_, target, words) => {
    await renderRouter(app, { initialUrl: noticePath({ target, kind: null })! });
    expect((await screen.findAllByText(words, {}, { timeout: 15000 })).length).toBeGreaterThan(0);
  },
);
