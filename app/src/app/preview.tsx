// Dev and staging only: every screen and state built in the screens-first steps (S1), so the
// owner can open each on the phone without waiting on the server. Opened from the status lines
// at the bottom of Home. It grows with each step.
import { Redirect, useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { FormScreen } from '../components/FormScreen';
import { Body, Button, Heading } from '../components/ui';
import { INVENTED_INVITE_ID, type WalletScenario } from '../data';
import { getAppEnv } from '../lib/appEnv';
import { RESEND_SECONDS } from '../lib/otp';
import { PREVIEW_PHONE } from '../lib/preview';
import { space } from '../theme';

type Item = {
  label: string;
  open: () => { pathname: string; params?: Record<string, string> };
  /** A tab, already open underneath: go back to it, not to a second copy. */
  tab?: boolean;
};

const homeState = (label: string, preview: string): Item => ({
  label,
  open: () => ({ pathname: '/', params: { preview } }),
  tab: true,
});

// `at` makes each tap start the state afresh, even when Explore is already showing it.
const exploreState = (label: string, preview: string): Item => ({
  label,
  open: () => ({ pathname: '/explore', params: { preview, at: String(Date.now()) } }),
  tab: true,
});

/** The ranked list and its search (canvas 5a to 5c) live in the Explore tab, over the map. */
const listState = (label: string, params: Record<string, string>): Item => ({
  label,
  open: () => ({ pathname: '/explore/list', params: { ...params, at: String(Date.now()) } }),
  tab: true,
});

/** Grove Coffee, the café on the check-in boards. */
const GROVE = 'grove-coffee';

/** Wallet's pages live in its tab; the scenario picks whose wallet (canvas 8a to 8c). */
const walletPage = (label: string, path: string, preview: WalletScenario = 'returning'): Item => ({
  label,
  open: () => ({ pathname: path, params: { preview } }),
  tab: true,
});

/** Redeem (8d) covers the screen, as the check-in pass does. */
const redeem = (label: string, cafe: string, reward: string, preview: WalletScenario): Item => ({
  label,
  open: () => ({ pathname: '/redeem', params: { cafe, reward, preview } }),
});

const checkIn = (label: string, preview: string): Item => ({
  label,
  open: () => ({ pathname: '/check-in', params: { cafe: GROVE, preview } }),
});

/** A code sent this long ago: the countdown reads 0:42. */
const COUNTING_AGE = (RESEND_SECONDS - 42) * 1000;
/** A code old enough that "Send a new code" shows. */
const OVER_AGE = (RESEND_SECONDS + 1) * 1000;

const invite = INVENTED_INVITE_ID;

function codeScreen(age: number, preview?: 'tooSoon') {
  return {
    pathname: '/sign-in/code',
    params: {
      phone: PREVIEW_PHONE,
      sentAt: String(Date.now() - age),
      invite,
      ...(preview ? { preview } : {}),
    },
  };
}

const SECTIONS: { title: string; note?: string; items: Item[] }[] = [
  {
    title: 'Sign in',
    items: [
      {
        label: '1a Landing from the SMS link',
        open: () => ({ pathname: '/sign-in/landing', params: { invite } }),
      },
      {
        label: '1b Phone number, from the invite',
        open: () => ({ pathname: '/sign-in', params: { invite } }),
      },
      { label: '1b Phone number, on its own', open: () => ({ pathname: '/sign-in' }) },
      {
        label: '1b Phone number, asked too soon',
        open: () => ({ pathname: '/sign-in', params: { invite, preview: 'tooSoon' } }),
      },
      { label: '1c Code, counting down', open: () => codeScreen(COUNTING_AGE) },
      { label: '1c Code, countdown over', open: () => codeScreen(OVER_AGE) },
      { label: '1c Code, asked too soon', open: () => codeScreen(OVER_AGE, 'tooSoon') },
      {
        label: '1d Welcome, card ready',
        open: () => ({ pathname: '/sign-in/welcome', params: { invite } }),
      },
    ],
  },
  {
    title: 'Home',
    items: [
      homeState('2 Home, a returning customer', 'returning'),
      homeState('2b Home, the first day', 'firstDay'),
      homeState('2 Home, not near a café', 'away'),
    ],
  },
  {
    title: 'Explore',
    note: 'The map scrolls up only: drag down to move up to cafés further away. Invented cafés and an invented time, 5 pm; walk times are invented too. 3a asks the phone for its location: allow it for nearest first, refuse it for 3e. Event pages come with S3.',
    items: [
      exploreState('3a Explore, the map', 'default'),
      exploreState('3b Explore, Lantern in focus', 'focus'),
      exploreState('3d Explore, nothing open nearby', 'nothingOpen'),
      exploreState('3e Explore, location off', 'locationOff'),
      exploreState('3f Explore, 360 wide', 'narrow'),
      exploreState('3a Explore, My cards on', 'myCards'),
      exploreState('C1a Events on, one tonight', 'events'),
      exploreState('C1b Events on, three at Grove tonight', 'eventsTwo'),
      exploreState('C1c Events on, none this week', 'eventsNone'),
    ],
  },
  {
    title: 'List and search',
    note: "Ranked from the invented reviews by the ranking rule, so a café has the same place on the map, its page and every list. 5a opens with Open now on, as drawn; the filters are the map's own. Change picks another neighbourhood or all of Lahore. Thistle and Dovecote have under 5 reviews, so they show New.",
    items: [
      listState('5a Ranked list, Gulberg III', { open: '1' }),
      listState('5a Ranked list, location off', { preview: 'locationOff' }),
      listState('5a Ranked list, all of Lahore', { scope: 'city' }),
      listState('5a Ranked list, Gulberg II with a new café', { area: 'Gulberg II' }),
      listState('5b Search, a neighbourhood ("Gulb")', { search: 'Gulb' }),
      listState('5b Search, a café by name ("lantern")', { search: 'lantern' }),
      listState('5c Search, no results ("bluebird")', { search: 'bluebird' }),
    ],
  },
  {
    title: 'Café',
    note: 'Grove at the invented 5 pm, or at 5:35 pm when it is closing soon and 7 pm when it has closed. On the map, tap the café in focus or its card for its sheet, and swipe the sheet up for its page. 4d shows Grove as new, with under 5 reviews.',
    items: [
      exploreState('4a Café sheet, open', 'selected'),
      exploreState('4b Café sheet, closing soon', 'closingSoon'),
      exploreState('4c Café sheet, closed', 'closed'),
      exploreState('4d Café sheet, a new café', 'newCafe'),
      exploreState('4e Full café page', 'page'),
      exploreState('4f Café sheet, you are here', 'here'),
      exploreState('4f You are here, after closing', 'hereClosed'),
    ],
  },
  {
    title: 'Check in',
    note: 'At Grove, where Ayesha holds a card at 4 of 6. The code renews every 30 seconds. In the 7b items the invented barista scans the pass 2.5 seconds after it opens. To see 7c for real, open 7a, lock the phone and unlock it after the code has changed.',
    items: [
      checkIn('7a Check-in pass', 'none'),
      checkIn('7b Success, the card fills (2 drinks)', 'full'),
      checkIn('7b Success, one drink', 'punch'),
      checkIn('7b Success, a new card (3 drinks)', 'newCard'),
      checkIn('7c Expired code', 'expired'),
    ],
  },
  {
    title: 'Wallet',
    note: "Ayesha holds four cards. Lantern is a chain of two cafés, so its reward works at either; that reward expires in 5 days. Ferrow was started at the counter, with nothing since. Grove has a reward after a check-in fills the card (7b, then See my reward). Showing a redeem code redeems nothing: only a barista's scan does, from M5.",
    items: [
      walletPage('8a Wallet, all punch cards', '/wallet'),
      walletPage('8a Wallet, the first day', '/wallet', 'firstDay'),
      walletPage('8b Card, Grove Coffee', '/wallet/grove-coffee'),
      walletPage('8b Card, a chain with a reward (Lantern)', '/wallet/lantern'),
      walletPage('8b Card, joined at the counter (Ferrow)', '/wallet/ferrow'),
      walletPage('8c Reward ready, card full today', '/wallet/grove-coffee/reward', 'filled'),
      walletPage(
        '8c Reward kept, a new card (3 drinks)',
        '/wallet/grove-coffee/reward',
        'filledAndNew',
      ),
      walletPage('8c Reward ready at a chain, expiring', '/wallet/lantern/reward'),
      redeem('8d Redeem at Grove', 'grove-coffee', 'grove-scan-reward-1', 'filled'),
      redeem('8d Redeem at a chain (Lantern)', 'lantern', 'lantern-4-reward-1', 'returning'),
    ],
  },
  {
    title: 'Design',
    items: [{ label: 'Component gallery', open: () => ({ pathname: '/gallery' }) }],
  },
];

export default function PreviewScreen() {
  const router = useRouter();
  if (getAppEnv() === 'prod') return <Redirect href={'/' as Href} />;

  return (
    <FormScreen
      testID="preview"
      title="Preview"
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/' as Href))}
    >
      <Body color="textMuted">
        Screens and states built so far. The cafés, people and numbers are invented.
      </Body>
      {SECTIONS.map((section) => (
        <View key={section.title} style={{ gap: space[2] }}>
          <Heading level="section">{section.title}</Heading>
          {section.note ? (
            <Body small color="textMuted">
              {section.note}
            </Body>
          ) : null}
          {section.items.map((item) => (
            <Button
              key={item.label}
              variant="secondary"
              size="compact"
              label={item.label}
              onPress={() => {
                // Cast: typed routes are generated by the dev server and are absent in CI.
                const to = item.open() as unknown as Href;
                if (item.tab) router.dismissTo(to);
                else router.push(to);
              }}
            />
          ))}
        </View>
      ))}
    </FormScreen>
  );
}
