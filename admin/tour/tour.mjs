// A click through the team's admin in a real browser, against a local stack with the seed.
// Everything in here is invented. Started by .github/workflows/admin-tour.yml (admin/README.md).
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const {
  SUPABASE_URL: API,
  SUPABASE_ANON_KEY: ANON,
  SERVICE_ROLE_KEY: SERVICE,
  DB_URL,
} = process.env;
const ADMIN = 'http://localhost:3000';
const SHOTS = new URL('./shots/', import.meta.url).pathname;
// The test numbers and codes of supabase/config.toml.
const TEAM = { phone: '3000000001', code: '604218' };
const OUTSIDER = { phone: '3000000002', code: '731950' };
const ASKER = { phone: '3000000003', code: '295846' };
const WIDE = { width: 1280, height: 900 };
const NARROW = { width: 390, height: 844 };

if (!API?.startsWith('http://127.0.0.1')) throw new Error('The tour runs on a local stack only.');
mkdirSync(SHOTS, { recursive: true });

const failures = [];
const faults = [];
let number = 0;

function check(truth, what) {
  if (!truth) throw new Error(what);
}

async function rest(path, { token = ANON, key = ANON, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      apikey: key,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} answered ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

const sql = (query) =>
  execFileSync('psql', [DB_URL, '-v', 'ON_ERROR_STOP=1', '-tAc', query], {
    encoding: 'utf8',
  }).trim();

function watch(page) {
  const at = () => page.url().replace(ADMIN, '');
  page.on('pageerror', (error) => faults.push(`${at()}: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') faults.push(`${at()}: console: ${message.text()}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 500) faults.push(`${response.url()} answered ${response.status()}`);
  });
}

async function shot(page, name) {
  number += 1;
  const file = `${String(number).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: `${SHOTS}${file}`, fullPage: true });
}

async function step(name, page, run) {
  try {
    await run();
    console.log(`ok    ${name}`);
  } catch (error) {
    failures.push(`${name}: ${error.message.split('\n').slice(0, 6).join(' | ')}`);
    console.log(`FAIL  ${name}`);
    await shot(page, `fail-${name.replace(/\W+/g, '-')}`).catch(() => {});
  }
}

const go = (page, path) => page.goto(`${ADMIN}${path}`, { waitUntil: 'networkidle' });
const sees = (page, text) => page.getByText(text).first().waitFor({ timeout: 15000 });
const row = (page, name) => page.locator('tbody tr', { hasText: name });

async function signIn(page, who) {
  await go(page, '/sign-in');
  await page.getByLabel('Mobile number').fill(who.phone);
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.getByLabel('Code', { exact: true }).fill(who.code);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

// Accounts: a member of the team, somebody who is not, and somebody who uses the app.
for (const who of [TEAM, OUTSIDER, ASKER]) {
  await rest('/auth/v1/admin/users', {
    key: SERVICE,
    token: SERVICE,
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

const browser = await chromium.launch();
const open = async () => {
  const context = await browser.newContext({ viewport: WIDE });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('dialog', (dialog) => {
    console.log(`      asked: ${dialog.message()}`);
    page.lastQuestion = dialog.message();
    dialog.accept();
  });
  watch(page);
  return page;
};

const visitor = await open();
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

const page = await open();
await step('the team signs in', page, async () => {
  await signIn(page, TEAM);
  await page.waitForURL(`${ADMIN}/cafes`);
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
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      check(over <= 0, `${size}: the page is ${over}px wider than the window`);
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
console.log(`\n${number} pictures, ${failures.length} failed steps, ${faults.length} errors`);
process.exit(failures.length || faults.length ? 1 : 0);
