// The organiser's way in and asking for a community (boards 12.1, 12.2, 12.15 to 12.21, 13.1 and
// 13.13), through the real router and tab bar, on the simulated world.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import TabsLayout from '../src/app/(tabs)/_layout';
import CommunitiesScreen from '../src/app/(tabs)/communities';
import CommunityScreen from '../src/app/(tabs)/communities/[id]';
import RequestScreen from '../src/app/communities/request';
import SubmitScreen from '../src/app/communities/submit';
import SentScreen from '../src/app/communities/submitted';
import EditPageScreen from '../src/app/organiser/[communityId]/edit';
import { noticeHref } from '../src/components/account/notices';
import { targetOf } from '../src/data/sim/read';
import { groupLink } from '../src/data/sim/rules/communityRequests';
import { currentWorld } from '../src/data/sim/store';
import { forgetAllCommunities } from '../src/lib/allCommunities';
import { keepCommunityDraft, keptCommunityDraft } from '../src/lib/keptCommunityDraft';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/lib/auth', () => ({ useAuthIfAny: () => null }));

jest.setTimeout(30_000);

const app = {
  _layout: () => <Stack screenOptions={{ headerShown: false, animation: 'none' }} />,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': () => <Text>Home screen</Text>,
  '(tabs)/explore/index': () => <Text>Explore</Text>,
  '(tabs)/wallet/index': () => <Text>Wallet</Text>,
  '(tabs)/leaderboard/index': () => <Text>Leaderboard</Text>,
  '(tabs)/communities/_layout': {
    unstable_settings: { initialRouteName: 'index' },
    default: () => <Stack screenOptions={{ headerShown: false, animation: 'none' }} />,
  },
  '(tabs)/communities/index': CommunitiesScreen,
  '(tabs)/communities/[id]/index': CommunityScreen,
  'communities/submit': SubmitScreen,
  'communities/submitted': SentScreen,
  'communities/request': RequestScreen,
  'communities/event/[id]': () => <Text>Event</Text>,
  'organiser/[communityId]/edit': EditPageScreen,
  'organiser/[communityId]/propose': () => <Text>Propose</Text>,
};

// The router's test library runs on fake timers.
const settle = () => act(async () => jest.advanceTimersByTimeAsync(600));
async function show(label: string) {
  const { pathname, params } = await openBoard(label);
  const path = pathname.replace(/\[(\w+)\]/g, (_, key: string) => params![key]!);
  await renderRouter(app, { initialUrl: `${path}?${new URLSearchParams(params)}` });
  await settle();
}
async function tap(testID: string) {
  // The screen on top: the ones under it stay mounted.
  await fireEvent.press(screen.getAllByTestId(testID).at(-1)!);
  await settle();
}
async function press(name: string) {
  await fireEvent.press(screen.getAllByRole('button', { name }).at(-1)!);
  await settle();
}
async function tab(name: string) {
  await fireEvent.press(within(screen.getByTestId('tab-bar')).getByText(name));
  await settle();
}
const requests = () => currentWorld()!.communities.requests ?? [];

beforeEach(async () => {
  jest.useFakeTimers();
  forgetAllCommunities();
  await keepCommunityDraft(null);
});

describe('the way in', () => {
  it('has the + and the line for someone who organises none (12.1, 12.2)', async () => {
    await show('12.2 Communities tab: nothing joined');
    expect(screen.getByRole('button', { name: 'Submit your community' })).toBeOnTheScreen();
    await press('Run a community? Submit it');
    expect(screen.getByTestId('submit-community-form')).toBeOnTheScreen();
  });

  it('shows what needs the organiser of one, and no + (12.15)', async () => {
    await show('12.15 Communities tab: you organise one');
    expect(screen.getByText('Managed by you')).toBeOnTheScreen();
    expect(screen.getByText('3 people waiting for your answer')).toBeOnTheScreen();
    expect(screen.queryByTestId('submit-community')).toBeNull();
    expect(screen.queryByTestId('mine-margin-notes')).toBeNull();
    expect(screen.queryByTestId('discover-margin-notes')).toBeNull();
  });

  it('opens the tab for the organiser of two, who needs them first (12.16)', async () => {
    await show('12.16 Communities tab: you organise two');
    const rows = within(screen.getByTestId('managed')).getAllByRole('button');
    expect(rows.map((r) => r.props.accessibilityLabel)).toEqual([
      'Margin Notes, 3 people waiting for your answer',
      expect.stringMatching(/^Open Verse, (Next event: |No event planned)/),
    ]);
    await tap('managed-open-verse');
    expect(screen.getByTestId('community-page')).toBeOnTheScreen();
    await press('View all communities');
    expect(screen.getByTestId('managed')).toBeOnTheScreen();
  });

  it('lands the organiser of one on their page each time they open the tab (13.1)', async () => {
    await show('13.1 Community page: organiser view');
    await tab('Home');
    await tab('Communities');
    expect(screen.getByTestId('organiser-chip')).toBeOnTheScreen();
    await press('View all communities');
    expect(screen.getByTestId('managed')).toBeOnTheScreen();
    await tab('Home');
    await tab('Communities');
    expect(screen.queryByTestId('managed')).toBeNull();
    expect(screen.getByTestId('organiser-chip')).toBeOnTheScreen();
  });
});

describe('asking for a community', () => {
  const type = async (testID: string, text: string) =>
    fireEvent.changeText(screen.getByTestId(testID), text);

  it('fills in, sends, waits, and withdraws', async () => {
    await show('12.1 Communities tab');
    await tap('submit-community');
    expect(screen.getByRole('button', { name: 'Send for approval' })).toBeDisabled();
    await type('ask-name', 'Gulberg Chess Nights');
    await tap('ask-kind-Games');
    await type('ask-about', 'A friendly chess night.');
    await type('ask-link', 'https://www.instagram.com/example/');
    await tap('ask-people-10 to 30');
    await tap('ask-often-Every week');
    // Closed before it is sent: what was typed is there again.
    await press('Close');
    await tap('submit-community');
    expect(screen.getByTestId('ask-name').props.value).toBe('Gulberg Chess Nights');
    await tap('ask-send');
    expect(screen.getByText('Sent to the Commotion team')).toBeOnTheScreen();
    expect(screen.queryByText(/You get a notification/)).toBeNull();
    expect(await keptCommunityDraft()).toBeNull();
    expect(requests()).toMatchObject([{ status: 'waiting', link: 'instagram.com/example' }]);

    await tap('sent-done');
    expect(screen.queryByTestId('submit-community')).toBeNull();
    await press('Your request: Gulberg Chess Nights. We are looking at it.');
    await tap('withdraw');
    expect(screen.getByText('Withdraw your request?')).toBeOnTheScreen();
    await tap('withdraw-confirm');
    expect(requests()).toEqual([]);
    expect(screen.getByTestId('submit-community')).toBeOnTheScreen();
    // "Withdraw the request and send it again."
    expect(await keptCommunityDraft()).toMatchObject({ name: 'Gulberg Chess Nights' });
  });

  it('turns the field red until it is changed, and keeps everything typed', async () => {
    await show('12.17 Submit your community');
    await type('ask-name', 'margin  notes');
    await tap('ask-send');
    expect(screen.getByText('A community already has this name')).toBeOnTheScreen();
    expect(screen.getByTestId('ask-link').props.value).toBe('instagram.com/example');
    await type('ask-name', 'Gulberg Chess Nights');
    expect(screen.queryByText('A community already has this name')).toBeNull();
    await type('ask-link', 'example.com/chess');
    await tap('ask-send');
    expect(screen.getByText('Use an Instagram or WhatsApp group link')).toBeOnTheScreen();
  });

  it('says it could not send', async () => {
    await show('12.17 Submit your community: no internet');
    expect(screen.getByText('Could not send. Try again')).toBeOnTheScreen();
    expect(screen.getByTestId('ask-name').props.value).toBe('Gulberg Chess Nights');
  });

  it('gives the reason and sends again, filled in (12.21)', async () => {
    await show('12.21 Community not approved');
    expect(screen.getByText(/We could not open the Instagram link/)).toBeOnTheScreen();
    await tap('send-again');
    expect(screen.getByTestId('ask-name').props.value).toBe('Gulberg Chess Nights');
    await tap('ask-send');
    expect(requests().map((r) => r.status)).toEqual(['declined', 'waiting']);
  });

  it('does not offer Send again or the + after breaking the rules', async () => {
    await show('12.21 Community not approved: it broke the rules');
    expect(screen.getByTestId('declined-final')).toBeOnTheScreen();
    expect(screen.queryByTestId('send-again')).toBeNull();
    await tap('declined-back');
    expect(screen.getByTestId('communities')).toBeOnTheScreen();
    expect(screen.queryByTestId('submit-community')).toBeNull();
  });

  it('starts the approved one on what to do first (13.13)', async () => {
    await show('13.13 Community page: just approved');
    expect(screen.getByText('0 of 3 done')).toBeOnTheScreen();
    await tap('first-about');
    expect(screen.getByTestId('edit-about').props.value).toMatch(/^A friendly chess night/);
    await tap('edit-save');
    expect(screen.getByText('1 of 3 done')).toBeOnTheScreen();
    expect(screen.queryByTestId('first-about')).toBeNull();
  });
});

it('opens the answer from its notice', () => {
  expect(noticeHref(targetOf('/communities/request')!)).toBe('/communities/request');
});

it('takes the links the server takes', () => {
  expect(groupLink('https://www.Instagram.com/a.b/?x=1')).toBe('instagram.com/a.b');
  expect(groupLink('https://chat.whatsapp.com/AbCdEfGhIjKl')).toBe(
    'chat.whatsapp.com/AbCdEfGhIjKl',
  );
  for (const bad of ['instagram.com', 'example.com/instagram.com/x', 'wa.me/123', '']) {
    expect(groupLink(bad)).toBeNull();
  }
});
