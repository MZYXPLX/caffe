// What every part of the tour uses: the browser, the pictures, the database and the storage of the local stack.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const {
  SUPABASE_URL: API,
  SUPABASE_ANON_KEY: ANON,
  SERVICE_ROLE_KEY: SERVICE,
  DB_URL,
} = process.env;
export const ADMIN = 'http://localhost:3000';
const SHOTS = fileURLToPath(new URL('./shots/', import.meta.url));
export const WIDE = { width: 1280, height: 900 };
export const NARROW = { width: 390, height: 844 };

if (!API?.startsWith('http://127.0.0.1')) throw new Error('The tour runs on a local stack only.');
mkdirSync(SHOTS, { recursive: true });

export const failures = [];
export const faults = [];
let number = 0;
export const pictures = () => number;

export function check(truth, what) {
  if (!truth) throw new Error(what);
}

export async function rest(path, { token = ANON, key = ANON, body, team = false } = {}) {
  const res = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      apikey: team ? SERVICE : key,
      Authorization: `Bearer ${team ? SERVICE : token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} answered ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

/** Puts a file where the app would. */
export async function upload(bucket, path, file, type) {
  const res = await fetch(`${API}/storage/v1/object/${bucket}/${path}`, {
    method: 'POST',
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': type },
    body: file,
  });
  if (!res.ok) throw new Error(`${bucket}/${path} answered ${res.status}: ${await res.text()}`);
}

/** Whether storage still gives this file, asked with the key that may read everything. */
export async function stored(bucket, path) {
  const res = await fetch(`${API}/storage/v1/object/${bucket}/${path}`, {
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
  });
  return res.ok;
}

const psql = (url, query) =>
  execFileSync('psql', [url, '-v', 'ON_ERROR_STOP=1', '-qtAc', query], { encoding: 'utf8' }).trim();
export const sql = (query) => psql(DB_URL, query);
export const quoted = (value) => `'${String(value).replaceAll("'", "''")}'`;

/** One query as this person in the app, who signed in with Google just now. */
export function as(person, query) {
  const claims = JSON.stringify({
    sub: person,
    role: 'authenticated',
    amr: [{ method: 'oauth', timestamp: Math.floor(Date.now() / 1000) }],
  });
  return sql(`begin; select set_config('request.jwt.claims', ${quoted(claims)}, true) is null;
              set local role authenticated; ${query}; commit;`)
    .split('\n')
    .at(-1);
}

/** An account as Google makes one. Without a name it is one that nobody finished. */
export function account(id, email, name = null) {
  sql(`insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at,
         raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new,
         email_change, phone_change, phone_change_token, email_change_token_current, reauthentication_token)
       values ('00000000-0000-0000-0000-000000000000', '${id}', 'authenticated', 'authenticated', '${email}',
         now(), now(), now(), '{"provider": "google", "providers": ["google"]}', '{}', '', '', '', '', '', '', '', '');
       insert into auth.identities (id, user_id, provider, provider_id, identity_data, created_at, updated_at)
       values (gen_random_uuid(), '${id}', 'google', 'example-${id}',
         jsonb_build_object('sub', 'example-${id}', 'email', '${email}'), now(), now());`);
  if (name) sql(`update public.users set display_name = ${quoted(name)} where id = '${id}'`);
  return id;
}

function watch(page) {
  const at = () => page.url().replace(ADMIN, '');
  page.on('pageerror', (error) => faults.push(`${at()}: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    // A page that does not exist answers 404, and the browser says so. It was asked for.
    if (page.mayBeMissing && message.text().includes('status of 404')) return;
    faults.push(`${at()}: console: ${message.text()}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 500) faults.push(`${response.url()} answered ${response.status()}`);
  });
}

export async function open(browser) {
  const context = await browser.newContext({ viewport: WIDE });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('dialog', (dialog) => {
    console.log(`      asked: ${dialog.message().replaceAll('\n', ' ')}`);
    page.lastQuestion = dialog.message();
    dialog.accept();
  });
  watch(page);
  return page;
}

export async function shot(page, name) {
  number += 1;
  const file = `${String(number).padStart(3, '0')}-${name}.png`;
  await page.screenshot({ path: `${SHOTS}${file}`, fullPage: true });
}

/** What sticks out at the side, or nothing: the page itself, or a table inside its card. */
export async function tooWide(page) {
  const { over, cut } = await page.evaluate(() => ({
    over: document.documentElement.scrollWidth - window.innerWidth,
    cut: [...document.querySelectorAll('.table-wrap')].filter((t) => t.scrollWidth > t.clientWidth)
      .length,
  }));
  if (over > 0) return `the page is ${over}px wider than the window`;
  return cut > 0 ? `${cut} of the tables are cut off at the side` : '';
}

/** A picture wide and one at 390 px, of the page as it stands. Nothing may be cut off at the side. */
export async function both(page, name) {
  const wide = [];
  for (const [size, viewport] of [
    ['wide', WIDE],
    ['narrow', NARROW],
  ]) {
    await page.setViewportSize(viewport);
    await shot(page, `${name}-${size}`);
    const what = await tooWide(page);
    if (what) wide.push(`${size}: ${what}`);
  }
  await page.setViewportSize(WIDE);
  check(wide.length === 0, wide.join(', '));
}

export async function step(name, page, run) {
  try {
    await run();
    console.log(`ok    ${name}`);
  } catch (error) {
    failures.push(`${name}: ${error.message.split('\n').slice(0, 6).join(' | ')}`);
    console.log(`FAIL  ${name}`);
    await shot(page, `fail-${name.replace(/\W+/g, '-')}`).catch(() => {});
  }
}

// Words that left Commotion (docs/LAUNCH-FLOWS.md). The kept pages of challenges have them on purpose.
export const OLD_WORDS =
  /caffe|partner caf|one-time card|\bpropos|\bprofile\b|\bXP\b|\bseasons?\b|\bleaderboard\b|—|!/i;

export function oldWords(text, where) {
  const line = text.split('\n').find((one) => OLD_WORDS.test(one));
  if (line) faults.push(`${where} says: ${line.trim().slice(0, 160)}`);
}

export async function go(page, path) {
  const response = await page.goto(`${ADMIN}${path}`, { waitUntil: 'networkidle' });
  if (!path.startsWith('/challenges')) {
    oldWords(await page.locator('body').innerText(), path.replace(/[0-9a-f-]{36}/g, 'one'));
  }
  return response;
}
export const sees = (page, text) => page.getByText(text).first().waitFor({ timeout: 15000 });
export const row = (page, name) => page.locator('tbody tr', { hasText: name });
/** The card or section that has this text. */
export const card = (page, text) => page.locator('main .card', { hasText: text }).first();
export const press = (within, name) => within.getByRole('button', { name, exact: true }).click();
export const gone = (locator) => locator.waitFor({ state: 'detached', timeout: 15000 });

/** Waits until it is so on the server: a button that was pressed takes a moment. */
export async function until(isSo, message) {
  for (let i = 0; i < 40; i += 1) {
    if (isSo()) return;
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new Error(message);
}

/** Every picture in there has loaded: a link that does not work shows as an empty box. */
export async function loaded(within, least = 1) {
  const images = within.locator('img');
  await images.first().waitFor();
  const wide = await images.evaluateAll((all) =>
    Promise.all(
      all.map((img) =>
        img.decode().then(
          () => img.naturalWidth,
          () => 0,
        ),
      ),
    ),
  );
  check(
    wide.length >= least && wide.every((n) => n > 0),
    `pictures are ${wide.join(', ')} px wide`,
  );
}

export async function signIn(page, who) {
  await go(page, '/sign-in');
  await page.getByLabel('Mobile number').fill(who.phone);
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.getByLabel('Code', { exact: true }).fill(who.code);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

// Google itself cannot be used here, so the page never gets there. What Google and Supabase would do is
// done in its place: the sign-in the admin asked for is answered for this account, and the browser goes
// back to the admin. From there on everything is as it is with Google.
const AUTH_DB = DB_URL.replace(/\/\/[^:]+:/, '//supabase_auth_admin:');

export async function withGoogle(page, person, { code } = {}) {
  await page.route(
    /\/auth\/v1\/authorize\?/,
    async (route) => {
      const asked = new URL(route.request().url()).searchParams;
      const back = new URL(asked.get('redirect_to'));
      if (person === 'cancels') {
        back.searchParams.set('error', 'access_denied');
      } else if (
        sql(`select banned_until > now() from auth.users where id = '${person}'`) === 't'
      ) {
        // Supabase looks at this before it makes a code.
        back.searchParams.set('error', 'access_denied');
        back.searchParams.set('error_code', 'user_banned');
        back.searchParams.set('error_description', 'User is banned');
      } else {
        const answer = randomUUID();
        psql(
          AUTH_DB,
          `insert into auth.flow_state (id, user_id, auth_code, code_challenge_method, code_challenge,
             provider_access_token, provider_refresh_token, provider_type, authentication_method, created_at, updated_at, auth_code_issued_at)
           values (gen_random_uuid(), '${person}', '${answer}', 's256', ${quoted(asked.get('code_challenge'))},
             '', '', 'google', 'oauth', now(), now(), now())`,
        );
        back.searchParams.set('code', answer);
      }
      await route.fulfill({
        contentType: 'text/html',
        body: `<script>location.replace(${JSON.stringify(back.href)})</script>`,
      });
    },
    { times: 1 },
  );
  await go(page, '/sign-in');
  if (code) {
    if (!(await page.getByLabel('One-time code').isVisible())) {
      await page.getByText('I have a one-time code to join the team').click();
    }
    await page.getByLabel('One-time code').fill(code);
  }
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
}
