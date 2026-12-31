// The ways in and out: signed out, not on the team, only a reviewer, a banned account, the one-time code
// that adds somebody to the team, and pages of things that are not there.
import { randomUUID } from 'node:crypto';

import {
  account,
  ADMIN,
  as,
  both,
  card,
  check,
  go,
  open,
  press,
  row,
  sees,
  shot,
  sql,
  step,
  withGoogle,
} from './lib.mjs';
import { GROVE, READERS, WHO } from './world.mjs';

/** Every page of the menu, for the rounds over all of them. */
export const PAGES = [
  '/brands',
  '/cafes',
  '/card-requests',
  '/missing-cafes',
  '/communities',
  '/community-requests',
  '/events',
  '/paid-events',
  '/verification',
  '/people-reports',
  '/reports',
  '/flags',
  '/deleted-accounts',
  '/team',
];

/** Nadia, whom Google knows and Commotion does not: an account nobody finished is taken away each time. */
function newNadia() {
  sql(`delete from auth.users where id = '${WHO.nadia}'`);
  account(WHO.nadia, 'nadia@example.com');
  return WHO.nadia;
}

export async function waysIn(browser, page) {
  const other = await open(browser);
  const teamLink = async (name) => {
    await go(page, '/team');
    await page.getByLabel('Who is it for').fill(name);
    // Pressed twice, one link.
    await page.getByRole('button', { name: 'Make a one-time link' }).dblclick();
    return (await page.locator('.made-link code').nth(1).innerText()).trim();
  };

  await step('signed out, every page asks to sign in', other, async () => {
    const deep = [
      `/cafes/${GROVE}`,
      `/communities/${READERS}`,
      '/cafes/give-card',
      '/challenges/new',
    ];
    for (const path of ['/', ...PAGES, ...deep]) {
      await go(other, path);
      check(other.url() === `${ADMIN}/sign-in`, `${path} went to ${other.url()}`);
    }
  });

  await step('Google cancelled, and a sign-in that got lost', other, async () => {
    await withGoogle(other, 'cancels');
    await sees(other, 'Signing in was cancelled.');
    await both(other, 'sign-in-cancelled');
    await go(other, `/auth/callback?code=${randomUUID()}`);
    await sees(other, 'That sign-in ran out or began in another browser.');
    await go(other, '/auth/callback');
    await sees(other, 'Could not sign you in.');
  });

  await step('somebody passing by is signed out, and leaves no account', other, async () => {
    await withGoogle(other, WHO.passer);
    await sees(other, 'This account is not on the Commotion team. You are signed out.');
    await both(other, 'sign-in-not-on-team');
    await go(other, '/cafes');
    check(other.url().includes('/sign-in'), 'cafés opened');
    check(
      sql(`select count(*) from auth.users where id = '${WHO.passer}'`) === '0',
      'their empty account stayed',
    );
  });

  await step('somebody who uses the app and is not on the team', other, async () => {
    await withGoogle(other, WHO.laila);
    await sees(other, 'This account is not on the Commotion team. You are signed out.');
    check(
      sql(`select count(*) from auth.users where id = '${WHO.laila}'`) === '1',
      'their account was taken away',
    );
  });

  await step('codes that do not work', other, async () => {
    await go(other, '/sign-in');
    await other.getByText('I have a one-time code to join the team').click();
    await other.getByLabel('One-time code').fill('K7P4');
    await other.getByRole('button', { name: 'Sign in with Google' }).click();
    await sees(other, 'A code is 12 letters and digits');
    await shot(other, 'sign-in-code-too-short');

    await withGoogle(other, newNadia(), { code: 'K7P4-8QMX-2RTN' });
    await sees(other, 'No link has this code.');
    await both(other, 'sign-in-code-wrong');

    const withdrawn = await teamLink('Somebody who left');
    await row(page, 'Somebody who left').getByRole('button', { name: 'Withdraw' }).click();
    await row(page, 'Somebody who left').getByText('Withdrawn', { exact: true }).waitFor();
    await withGoogle(other, newNadia(), { code: withdrawn });
    await sees(other, 'The team withdrew this code.');

    const forACafe = JSON.parse(
      sql(`select private.new_role_link('owner', 'Somebody else', '${GROVE}')`),
    ).code;
    await withGoogle(other, newNadia(), { code: forACafe });
    await sees(other, 'This code is for a café or a community. Use it in the Commotion app.');
    sql(`delete from private.role_links where name = 'Somebody else'`);

    const old = JSON.parse(sql(`select private.new_role_link('team', 'Somebody late')`)).code;
    sql(
      `update private.role_links set expires_at = now() - interval '1 minute' where name = 'Somebody late'`,
    );
    await withGoogle(other, newNadia(), { code: old });
    await sees(other, 'This code has run out.');
  });

  let code = '';
  await step('a one-time code adds somebody to the team', other, async () => {
    code = await teamLink('Nadia Aziz');
    await both(page, 'team-link-made');
    check(
      sql(`select count(*) from private.role_links where name = 'Nadia Aziz'`) === '1',
      'more than one link for Nadia',
    );
    await withGoogle(other, newNadia(), { code });
    await sees(other, 'This code was made for Nadia Aziz.');
    await both(other, 'join-the-team');
    await other.getByRole('button', { name: 'Join the team' }).dblclick();
    await other.waitForURL(`${ADMIN}/cafes`);
    await go(other, '/team');
    await sees(other, '(you)');
    await both(other, 'team-of-two');
    check(
      sql(`select count(*) from public.admins where user_id = '${WHO.nadia}'`) === '1',
      'Nadia is not on the team',
    );
  });

  await step('the same code again', other, async () => {
    const third = await open(browser);
    await withGoogle(third, WHO.laila, { code });
    await sees(third, 'This code was used already.');
    await third.context().close();
  });

  await step('signing out', other, async () => {
    await go(other, '/flags');
    await press(other, 'Sign out');
    await other.waitForURL(/sign-in/);
    await go(other, '/flags');
    check(other.url().includes('/sign-in'), 'flags opened after signing out');
    await withGoogle(other, WHO.nadia);
    await other.waitForURL(`${ADMIN}/cafes`);
  });

  await step('somebody taken off the team is out at once', page, async () => {
    await go(page, '/team');
    await row(page, 'No name yet').getByRole('button', { name: 'Take off the team' }).click();
    await card(page, 'Taken off').waitFor();
    await both(page, 'team-taken-off');
    check(
      sql(`select count(*) from public.admins where user_id = '${WHO.nadia}'`) === '0',
      'Nadia is still on the team',
    );
    await go(other, '/cafes');
    await sees(other, 'This account is not on the Commotion team.');
  });

  await step('a banned account cannot sign in', other, async () => {
    await withGoogle(other, WHO.faris);
    await sees(other, 'This account cannot use Commotion. You are signed out.');
    await shot(other, 'sign-in-banned');
    check(!(await other.getByRole('link', { name: 'Cafés' }).count()), 'the menu is there');
  });

  await step('pages of things that are not there', page, async () => {
    page.mayBeMissing = true;
    const nobody = randomUUID();
    for (const path of [
      `/cafes/${nobody}`,
      '/cafes/not-an-id',
      `/cafes/${GROVE}/staff/${nobody}`,
      '/cafes/give-card',
      `/cafes/give-card?cafe=${nobody}`,
      `/brands/${nobody}`,
      '/brands/not-an-id',
      `/communities/${nobody}`,
      '/communities/not-an-id',
      `/community-requests/${nobody}`,
      `/events/${nobody}`,
      '/events/not-an-id',
      `/paid-events/${nobody}`,
      `/verification/${nobody}`,
      '/verification/not-an-id',
      '/cafes?page=99',
      '/events?page=99',
      '/nothing-here',
    ]) {
      const response = await go(page, path);
      check(response.status() < 500, `${path} answered ${response.status()}`);
      const words = await page.locator('main').innerText();
      check(words.trim().length > 20, `${path} says only: ${words}`);
      check(await page.getByRole('navigation', { name: 'Main' }).count(), `${path} has no menu`);
      await shot(page, `not-there${path.replace(nobody, 'one').replace(/\W+/g, '-')}`);
    }
    page.mayBeMissing = false;
  });
  await other.context().close();

  await step('what a caller off the team gets from the server', page, async () => {
    // Behind the pages: the same questions asked of the server by somebody signed in to the app.
    for (const ask of ['team_deleted_accounts()', 'team_people_reports()', 'team_roles()']) {
      let refused = false;
      try {
        as(WHO.laila, `select public.${ask}`);
      } catch {
        refused = true;
      }
      check(refused, `${ask} answered somebody who is not on the team`);
    }
  });
}
