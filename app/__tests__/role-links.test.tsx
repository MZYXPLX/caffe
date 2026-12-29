// One-time links that give a role (docs/contracts/sign-in.md): what a link does is shown before the
// person accepts, a typed code is the other way in, and each refusal says what to do.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import RoleLink from '../src/app/l/[code]';
import TypeLinkCode from '../src/app/l/index';
import SignIn from '../src/app/sign-in/index';
import { linkCodeIn, type RoleOffer } from '../src/data';
import { MARGIN_NOTES } from '../src/data/invented';
import { liveRoleLinks } from '../src/data/live/roleLinks';
import { currentWorld, playAsCustomer, playSignedOut, resetWorld } from '../src/data/sim';
import { SIM_LINKS } from '../src/data/sim/roleLinks';
import { AuthProvider } from '../src/lib/auth';
import { fakeSupabase } from '../testing/fakeSupabase';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const app = {
  _layout: () => (
    <AuthProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </AuthProvider>
  ),
  explore: () => <Text>Explore screen</Text>,
  'l/index': TypeLinkCode,
  'l/[code]': RoleLink,
  'sign-in/index': SignIn,
  'organiser/[id]': () => <Text>Organiser screen</Text>,
};
const settle = () => act(async () => {});
const press = async (testID: string) => {
  await fireEvent.press(await screen.findByTestId(testID));
  await settle();
};
const roles = () => currentWorld()!.communities.roles.filter((r) => r.communityId === MARGIN_NOTES);

beforeEach(async () => {
  await resetWorld();
});

it('reads a code as typed, and out of a pasted link', () => {
  for (const raw of [
    'K7P4-8QMX-2RTN',
    ' k7p4 8qmx 2rtn ',
    'https://thecommotion.app/l/K7P4-8QMX-2RTN?x=1',
  ]) {
    expect(linkCodeIn(raw)).toBe('K7P48QMX2RTN');
  }
});

it('signed out: signs in first, comes back to the link, shows what it does, and accepts', async () => {
  await playSignedOut();
  const view = await renderRouter(app, { initialUrl: `/l/${SIM_LINKS.organiser}` });
  await waitFor(() => expect(view.getPathname()).toBe('/sign-in'));
  expect(screen.getByText('Sign in to open your link')).toBeOnTheScreen();
  await press('continue-google');
  await waitFor(() => expect(view.getPathname()).toBe(`/l/${SIM_LINKS.organiser}`));
  const before = roles().length;
  expect(await screen.findByText('Become a co-host of Margin Notes')).toBeOnTheScreen();
  expect(roles()).toHaveLength(before);
  await press('link-accept');
  expect(screen.getByText('You are a co-host of Margin Notes')).toBeOnTheScreen();
  expect(roles()).toHaveLength(before + 1);
  await press('link-open');
  expect(view.getPathname()).toBe(`/organiser/${MARGIN_NOTES}`);
});

it('changes nothing for somebody who does not accept', async () => {
  await playAsCustomer('ayesha');
  const before = roles().length;
  const view = await renderRouter(app, { initialUrl: `/l/${SIM_LINKS.organiser}` });
  await press('link-close');
  expect(view.getPathname()).toBe('/explore');
  expect(roles()).toHaveLength(before);
});

it('takes a typed code, and says when it was used already', async () => {
  await playAsCustomer('ayesha');
  const view = await renderRouter(app, { initialUrl: '/l' });
  expect(screen.getByTestId('link-code-open')).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId('link-code-input'), 'used-used-used');
  await press('link-code-open');
  expect(view.getPathname()).toBe(`/l/${SIM_LINKS.used}`);
  expect(await screen.findByText(/has been used already/)).toBeOnTheScreen();
  await press('link-again');
  expect(view.getPathname()).toBe('/l');
});

describe('on the server', () => {
  const offer: RoleOffer = {
    role: 'owner',
    name: 'Example Person',
    place: { kind: 'cafe', id: 'c-1', name: 'Grove Coffee' },
    expiresAt: '2026-12-30T12:00:00Z',
  };
  const { expiresAt, ...rest } = offer;
  const json = { ...rest, expires_at: expiresAt };

  it('looks without changing anything, and reads everything again once accepted', async () => {
    const changed = jest.fn();
    const fake = fakeSupabase({
      rpcs: { role_link: () => ({ data: json }), use_role_link: () => ({ data: json }) },
    });
    const links = liveRoleLinks({ client: () => fake.client, changed });
    expect(await links.look('K7P48QMX2RTN')).toEqual({ ok: true, offer });
    expect(changed).not.toHaveBeenCalled();
    expect(await links.accept('K7P48QMX2RTN')).toEqual({ ok: true, offer });
    expect(fake.rpc).toHaveBeenLastCalledWith('use_role_link', { p_code: 'K7P48QMX2RTN' });
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ code: 'CF102', details: 'wrong' }, 'wrong'],
    [{ code: 'CF102', details: 'expired' }, 'expired'],
    [{ code: 'CF103', details: 'full' }, 'full'],
    [{ code: 'CF103', details: 'name_taken' }, 'nameTaken'],
    [{ code: 'CF101', details: 'test_login' }, 'testLogin'],
    [{ code: '42501' }, 'signedOut'],
    [{ code: '', message: 'fetch failed' }, 'network'],
    [{ code: 'XX000' }, 'failed'],
  ])('reads the refusal %o', async (error, problem) => {
    const changed = jest.fn();
    const fake = fakeSupabase({ rpcs: { use_role_link: () => ({ error }) } });
    const links = liveRoleLinks({ client: () => fake.client, changed });
    expect(await links.accept('K7P48QMX2RTN')).toEqual({ ok: false, problem });
    expect(changed).not.toHaveBeenCalled();
  });
});
