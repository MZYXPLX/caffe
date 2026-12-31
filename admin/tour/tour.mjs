// A click through the team's admin in a real browser, against a local stack with the seed.
// Everything in here is invented. Started by .github/workflows/admin-tour.yml (admin/README.md).
import { chromium } from 'playwright';

import { PAGES, waysIn } from './doors.mjs';
import {
  ADMIN,
  both,
  check,
  failures,
  faults,
  go,
  NARROW,
  open,
  pictures,
  rest,
  row,
  sees,
  shot,
  signIn,
  sql,
  step,
  tooWide,
  WIDE,
} from './lib.mjs';
import { people } from './people.mjs';
import { hideCommunity, notices, places } from './places.mjs';
import { makePeople, makeReports } from './world.mjs';

// The test numbers and codes of supabase/config.toml.
const TEAM = { phone: '3000000001', code: '604218' };
const OUTSIDER = { phone: '3000000002', code: '731950' };
const ASKER = { phone: '3000000003', code: '295846' };

// Accounts: a member of the team, somebody who is not, and somebody who uses the app.
for (const who of [TEAM, OUTSIDER, ASKER]) {
  await rest('/auth/v1/admin/users', {
    team: true,
    body: { phone: `+92${who.phone}`, phone_confirm: true },
  });
}
sql(`insert into public.admins (user_id)
     select id from public.users where phone in ('+92${TEAM.phone}', '92${TEAM.phone}')`);
await rest('/auth/v1/otp', { body: { phone: `+92${ASKER.phone}` } });
const asker = (
  await rest('/auth/v1/verify', {
    body: { phone: `+92${ASKER.phone}`, token: ASKER.code, type: 'sms' },
  })
).access_token;
const fernhouse = sql(`select id from public.cafes where name = 'Fernhouse'`);
const cafePage = (id) => rest('/rest/v1/rpc/cafe_page', { token: asker, body: { p_cafe_id: id } });

// Chrome itself, as the team has it: unlike the browser of Playwright it plays the video a phone records.
const browser = await chromium.launch({ channel: 'chrome' });
const visitor = await open(browser);
await step('signed out cannot get in', visitor, async () => {
  for (const path of ['/cafes', '/card-requests', '/missing-cafes', '/cafes/hours', '/team']) {
    await go(visitor, path);
    check(visitor.url().includes('/sign-in'), `${path} opened for somebody signed out`);
  }
  await shot(visitor, 'sign-in');
});
await step('not on the team cannot get in', visitor, async () => {
  await signIn(visitor, OUTSIDER);
  await sees(visitor, 'not on the Commotion team');
  await shot(visitor, 'not-on-team');
  await go(visitor, '/cafes');
  check(!(await visitor.getByRole('heading', { name: 'Cafés' }).count()), 'cafés opened');
});

const page = await open(browser);
await step('the team signs in', page, async () => {
  await signIn(page, TEAM);
  await page.waitForURL(`${ADMIN}/cafes`);
});

await step('the menu on a phone', page, async () => {
  await page.setViewportSize(NARROW);
  await go(page, '/cafes');
  const menu = page.getByRole('navigation', { name: 'Main' });
  check(
    !(await menu.getByRole('link').count()),
    'the links are there before the button is pressed',
  );
  await menu.getByRole('button', { name: 'Menu' }).click();
  await shot(page, 'menu-open');
  await menu.getByRole('link', { name: 'Flags' }).click();
  await page.waitForURL(/\/flags$/);
  await menu.getByRole('link').first().waitFor({ state: 'hidden' });
  await page.setViewportSize(WIDE);
});

await step('every page with nothing on it yet', page, async () => {
  // The seed has cafés, brands, a community and an event. The rest has nothing yet.
  for (const path of PAGES) {
    await go(page, path);
    check(await page.locator('main').innerText(), `${path} is blank`);
    check(!(await page.locator('main .error').count()), `${path} shows an error`);
    if (!['/brands', '/cafes', '/communities', '/events', '/team'].includes(path)) {
      check(await page.locator('main .empty').count(), `${path} does not say that it is empty`);
    }
    await both(page, `empty${path.replace('/', '-')}`);
  }
  for (const path of ['/events?find=nothinglikeit', '/verification?find=nothinglikeit']) {
    await go(page, path);
    await page.locator('main .empty').first().waitFor();
  }
});

await step('the list of cafés, filter and search', page, async () => {
  await go(page, '/cafes');
  await sees(page, 'Grove Coffee');
  check((await row(page, 'Fernhouse').innerText()).includes('None'), 'Fernhouse shows a card');
  await shot(page, 'cafes');
  await page.getByLabel('Punch card').selectOption('without');
  await page.getByRole('button', { name: 'Search' }).click();
  await page.waitForURL(/card=without/);
  await row(page, 'Fernhouse').waitFor();
  check(!(await row(page, 'Grove Coffee').count()), 'a café with a card passed the filter');
  await shot(page, 'cafes-without-card');
  await go(page, '/cafes');
  await page.getByLabel('Name').fill('fern');
  await page.getByRole('button', { name: 'Search' }).click();
  await page.waitForURL(/find=fern/);
  await row(page, 'Fernhouse').waitFor();
  check((await page.locator('tbody tr').count()) === 1, 'the search found more than Fernhouse');
  await go(page, '/cafes?find=nothinglikeit');
  await sees(page, 'No café matches.');
  await shot(page, 'cafes-none-found');
});

let added = '';
await step('add a café without a brand', page, async () => {
  await go(page, '/cafes/new');
  await shot(page, 'cafe-new');
  await page.getByRole('button', { name: 'Add café' }).click();
  await sees(page, 'Choose a building.');
  await shot(page, 'cafe-new-empty');
  await page.getByLabel('Name', { exact: true }).fill('Tin Kettle Test');
  await page.getByLabel('Area', { exact: true }).fill('Gulberg III');
  await page.getByLabel('City', { exact: true }).fill('Lahore');
  await page.getByLabel('Address', { exact: true }).fill('Example address');
  await page.getByLabel('Latitude').fill('31.5117');
  await page.getByLabel('Longitude').fill('74.3436');
  await page.getByLabel('Building', { exact: true }).selectOption('kiosk');
  await page.getByLabel('Colour', { exact: true }).selectOption('brick');
  await page.getByLabel('Status', { exact: true }).selectOption('live');
  await page.getByRole('button', { name: 'Add café' }).click();
  await page.waitForURL(/\/cafes\/[0-9a-f-]{36}/);
  added = page.url().match(/cafes\/([0-9a-f-]{36})/)[1];
  await sees(page, 'None yet. Owners, baristas and a counter phone come with the card.');
  check(!(await page.locator('#staff-title').count()), 'a café without a card has a staff part');
  check(!(await page.locator('#counters-title').count()), 'it has a counter phones part');
  await shot(page, 'cafe-without-card');
  await go(page, '/cafes?card=without');
  await row(page, 'Tin Kettle Test').waitFor();
});

await step('somebody asks for a card at Fernhouse', page, async () => {
  await rest('/rest/v1/rpc/ask_for_card', { token: asker, body: { p_cafe_id: fernhouse } });
  await go(page, '/card-requests');
  const line = await row(page, 'Fernhouse').innerText();
  check(/\b1\b/.test(line), `card requests says: ${line}`);
  await shot(page, 'card-requests');
});

await step('give Fernhouse its card', page, async () => {
  await go(page, `/cafes/${fernhouse}`);
  await shot(page, 'fernhouse-before');
  await page.getByRole('link', { name: 'Give a punch card' }).click();
  await page.waitForURL(/give-card/);
  await sees(page, '1 person will be told');
  await shot(page, 'give-card-one');
  await page.getByLabel('Brand name').fill('Fernhouse');
  await page.getByLabel('Card slots').fill('6');
  await page.getByLabel('Reward text').fill('6 punches = 1 free drink');
  await page.getByRole('button', { name: 'Give the punch card' }).click();
  await page.waitForURL(/told=1/);
  check(page.lastQuestion?.includes('1 person'), `asked: ${page.lastQuestion}`);
  await sees(page, '1 person was told.');
  await shot(page, 'fernhouse-after');
  check(await page.locator('#staff-title').count(), 'no staff part after the card');
  const notices = await rest('/rest/v1/notifications?select=kind,title,body,target', {
    token: asker,
  });
  console.log(`      notices: ${JSON.stringify(notices)}`);
  check(JSON.stringify(notices).includes('Fernhouse'), 'no notice about Fernhouse');
  const queued = sql(`select count(*) from public.notifications where body like '%Fernhouse%'
                      or title like '%Fernhouse%'`);
  check(queued === '1', `${queued} notices about Fernhouse`);
});

await step('give two cafés a card at once', page, async () => {
  sql(`insert into public.cafes (brand_id, name, location, area, city, address, hours, status,
         building, paint, has_card)
       select null, n, location, area, city, address, hours, status, building, paint, false
         from public.cafes, unnest(array['Paper Lantern Test', 'Quiet Corner Test']) n
        where name = 'Tin Kettle Test'`);
  await go(page, '/cafes?card=without');
  await page.getByLabel('Choose Paper Lantern Test').check();
  await page.getByLabel('Choose Quiet Corner Test').check();
  await page.getByRole('button', { name: 'Give a punch card' }).click();
  await page.waitForURL(/give-card/);
  await sees(page, 'Nobody asked');
  await shot(page, 'give-card-two');
  await page.getByRole('button', { name: 'Give the punch card' }).click();
  await sees(page, 'Enter');
  await shot(page, 'give-card-two-empty');
  await page.getByLabel('Brand name').fill('Lantern and Corner');
  await page.getByLabel('Card slots').fill('8');
  await page.getByLabel('Reward text').fill('8 punches = 1 free drink');
  await page.getByRole('button', { name: 'Give the punch card' }).click();
  await page.waitForURL(/card=with&told=0/);
  await row(page, 'Paper Lantern Test').waitFor();
  await row(page, 'Quiet Corner Test').waitFor();
  await shot(page, 'cafes-after-two');
});

await step('general opening hours', page, async () => {
  await go(page, '/cafes');
  await page.getByRole('link', { name: 'General opening hours' }).click();
  await page.waitForURL(/hours/);
  await shot(page, 'general-hours');
  await page.getByLabel('Monday').fill('late morning');
  await page.getByRole('button', { name: 'Save hours' }).click();
  await page.locator('[aria-invalid="true"]').first().waitFor();
  await shot(page, 'general-hours-wrong');
  for (const day of [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ]) {
    await page.getByLabel(day).fill('07:15-21:45');
  }
  await page.getByRole('button', { name: 'Save hours' }).click();
  await sees(page, 'General opening hours saved.');
  await shot(page, 'general-hours-saved');
  const seen = JSON.stringify(await cafePage(added));
  check(seen.includes('07:15') && seen.includes('21:45'), `cafe_page answered ${seen}`);
});

await step('missing cafés', page, async () => {
  const tell = () =>
    rest('/rest/v1/rpc/tell_missing_cafe', {
      token: asker,
      body: { p_name: 'Copper Spoon Test', p_area: 'Model Town' },
    });
  const list = async () => {
    await go(page, '/missing-cafes');
    return page.locator('section').first();
  };
  const onList = async () => (await list()).locator('tr', { hasText: 'Copper Spoon Test' });
  await tell();
  let line = await (await onList()).innerText();
  check(line.includes('Model Town') && line.includes('1 person'), `the line says: ${line}`);
  await shot(page, 'missing-cafes');
  await (await onList()).getByRole('button', { name: 'Added' }).click();
  await sees(page, 'Nobody is missing a café.');
  await shot(page, 'missing-cafes-added');
  await tell();
  check(await (await onList()).count(), 'it did not come back after being named again');
  await shot(page, 'missing-cafes-back');
  await (await onList()).getByRole('button', { name: 'Not a café' }).click();
  await sees(page, 'Nobody is missing a café.');
  await tell();
  check(!(await (await onList()).count()), 'Not a café came back');
  await page.getByRole('button', { name: 'Put back on the list' }).click();
  // Waited for where it is: going to the page again could cut the tap off.
  await page.locator('section').first().locator('tr', { hasText: 'Copper Spoon Test' }).waitFor();
});

let world;
await step('the invented people, and what they send', page, async () => {
  makePeople(TEAM.phone);
  world = await makeReports(browser);
});
if (world) {
  await people(browser, page, world);
  await places(browser, page, world, asker);
  await hideCommunity(page);
  await waysIn(browser, page);
  await notices(page);
}

await step('the next page of cafés', page, async () => {
  sql(`insert into public.cafes (brand_id, name, location, area, city, address, hours, status,
         building, paint, has_card)
       select null, 'Sample Stall ' || lpad(g::text, 2, '0'), location, area, city, address, hours,
              status, building, paint, false
         from public.cafes, generate_series(1, 55) g where name = 'Tin Kettle Test'`);
  await go(page, '/cafes');
  await sees(page, 'Page 1 of 2');
  await page.getByRole('link', { name: 'Next' }).click();
  await page.waitForURL(/page=2/);
  await sees(page, 'Page 2 of 2');
  check((await page.locator('tbody tr').count()) > 0, 'the second page is empty');
  await shot(page, 'cafes-page-2');
});

// Every other page, wide and narrow. A page about one thing is opened from the first link to one.
const grove = sql(`select id from public.cafes where name = 'Grove Coffee'`);
const paths = [
  '/cafes',
  `/cafes/${grove}`,
  `/cafes/${grove}/staff/${sql(`select id from public.cafe_staff where cafe_id = '${grove}' limit 1`)}`,
  `/cafes/${fernhouse}`,
  `/cafes/give-card?cafe=${added}`,
  '/cafes/hours',
  '/cafes/new',
  '/card-requests',
  '/missing-cafes',
  '/brands',
  '/brands/new',
  '/communities',
  '/communities/new',
  '/community-requests',
  '/events',
  '/paid-events',
  '/verification',
  '/people-reports',
  '/reports',
  '/flags',
  '/deleted-accounts',
  '/challenges',
  '/challenges/new',
  '/team',
];
const followed = new Set();
for (let i = 0; i < paths.length; i += 1) {
  const path = paths[i];
  await step(`opens ${path.replace(/[0-9a-f-]{36}/g, 'one')}`, page, async () => {
    for (const [size, viewport] of [
      ['wide', WIDE],
      ['narrow', NARROW],
    ]) {
      await page.setViewportSize(viewport);
      const response = await go(page, path);
      check(response.status() < 400, `answered ${response.status()}`);
      await page.locator('h1').first().waitFor();
      const body = await page.locator('body').innerText();
      check(!/Could not load|Application error/.test(body), 'the page says it could not load');
      const name = path.replace(/[0-9a-f-]{36}/g, 'one').replace(/\W+/g, '-');
      await shot(page, `${size}${name}`);
      const what = await tooWide(page);
      check(!what, `${size}: ${what}`);
    }
    for (const kind of [
      'brands',
      'communities',
      'community-requests',
      'events',
      'paid-events',
      'verification',
    ]) {
      if (path !== `/${kind}` || followed.has(kind)) continue;
      const links = await page.locator(`main a[href^="/${kind}/"]`).all();
      for (const link of links) {
        const href = await link.getAttribute('href');
        if (/\/[0-9a-f-]{36}$/.test(href)) {
          followed.add(kind);
          paths.push(href);
          break;
        }
      }
    }
  });
}

await browser.close();

if (faults.length) console.log(`\nErrors in the browser:\n${[...new Set(faults)].join('\n')}`);
if (failures.length) console.log(`\nFailed:\n${failures.join('\n')}`);
console.log(`\n${pictures()} pictures, ${failures.length} failed steps, ${faults.length} errors`);
process.exit(failures.length || faults.length ? 1 : 0);
