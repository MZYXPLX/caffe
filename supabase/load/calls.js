// The requests the app and the counter phone make, one function for each screen, as app/src/data/live asks them.
// A screen that changes what it asks changes here too.
import encoding from 'k6/encoding';
import crypto from 'k6/crypto';
import http from 'k6/http';
import { Counter, Trend } from 'k6/metrics';

const { API_URL, ANON_KEY, JWT_SECRET } = __ENV;
const CITY = { p_city: 'Lahore' };
const CAFE = 'id,name,area,city,brand_id,building,paint';
const BRAND = 'id,name,card_slots,reward_text';
const CARD = 'brand_id,punches,slots,created_at';
const VISIT = 'id,cafe_id,created_at,drinks,method,undone_at';

/** How long a whole screen took, or a whole scan; how large an answer is; and what should not have happened. */
export const whole = new Trend('whole', true);
const size = new Trend('size');
export const wrong = new Counter('wrong');
/** Things that are counted, such as who was told that they came. */
export const counted = new Counter('counted');

const tokens = {};
/** A session of that person, as Supabase Auth would sign it. */
export function tokenOf(id) {
  if (!tokens[id]) {
    const part = (value) => encoding.b64encode(JSON.stringify(value), 'rawurl');
    const exp = Math.floor(Date.now() / 1000) + 7200;
    const text = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: id, role: 'authenticated', aud: 'authenticated', exp })}`;
    tokens[id] = `${text}.${crypto.hmac('sha256', JWT_SECRET, text, 'base64rawurl')}`;
  }
  return tokens[id];
}

const request = (method, name, path, body, person, refusals = []) => ({
  method,
  url: `${API_URL}/rest/v1/${path}`,
  body: body && JSON.stringify(body),
  params: {
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${person ? tokenOf(person) : ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    tags: { name },
  },
  refusals,
});
/** A function. `refusals` are the codes that are a good answer too. */
export const rpc = (name, body, person, refusals) => request('POST', name, `rpc/${name}`, body, person, refusals);
const read = (table, query, person) => request('GET', table, `${table}?${query}`, null, person);

/** All at the same time, as Promise.all does. Gives the answers. */
export function ask(...requests) {
  return http.batch(requests).map((answer, i) => {
    const { params, refusals } = requests[i];
    size.add(answer.body ? answer.body.length : 0, params.tags);
    const said = answer.body ? answer.json() : null;
    if (answer.status >= 400 || answer.status === 0) {
      if (!said || !refusals.includes(said.code)) {
        wrong.add(1, params.tags);
        console.error(`${params.tags.name}: ${answer.status} ${answer.body || answer.error}`);
      }
      return { refused: said ? said.code : 'none', ms: answer.timings.duration };
    }
    return { said, ms: answer.timings.duration };
  });
}
export function timed(name, run) {
  const from = Date.now();
  const answer = run();
  whole.add(Date.now() - from, { name });
  return answer;
}

const bytes = (hex) => new Uint8Array(hex.match(/../g).map((pair) => parseInt(pair, 16))).buffer;
/** The text of the QR code on that person's phone now. */
export function passOf([, device, secret]) {
  const step = new DataView(new ArrayBuffer(8));
  step.setUint32(4, Math.floor(Date.now() / 30000));
  const mac = new DataView(bytes(crypto.createHMAC('sha1', bytes(secret)).update(step.buffer).digest('hex')));
  const code = (mac.getUint32(mac.getUint8(19) & 15) & 0x7fffffff) % 1000000;
  return `caffe1:${device}:${String(code).padStart(6, '0')}`;
}

/** The counter phone: it reads the code, the barista sets the drinks, and the visit is recorded. */
export function scan(token, person, drinks, event) {
  const code = { p_shift_token: token, p_payload: passOf(person) };
  const [seen] = ask(rpc('staff_scan', code));
  const [done] = ask(rpc('staff_record_visit', { ...code, p_drinks: drinks, ...(event ? { p_event_id: event } : {}) }));
  whole.add(seen.ms + done.ms, { name: 'scan to done' });
  return done.said || {};
}

const cafeAndBrand = ([id, , , cafe]) =>
  read('cafes', `select=${CAFE},brands(${BRAND},cafes(${CAFE},location,status),cards(${CARD}))&id=eq.${cafe}&brands.cards.user_id=eq.${id}`, id);
/** The check-in screen opens, and then asks every 2 seconds whether somebody scanned it. */
export const openPass = (person) =>
  ask(
    cafeAndBrand(person),
    read('devices', `select=revoked_at&id=eq.${person[1]}`, person[0]),
    read('users', `select=display_name&id=eq.${person[0]}`, person[0]),
  );
export function lastVisits([id, device, , cafe]) {
  const poll = request('GET', 'visits, every 2 s', `visits?select=${VISIT}&user_id=eq.${id}&cafe_id=in.(${cafe})&device_id=eq.${device}&order=created_at.desc&limit=10`, null, id);
  return ask(poll)[0].said || [];
}
/** The punches land on the person's own phone, and Home behind it reads again. */
export function landed(person, visit) {
  const [id] = person;
  timed('punches land', () => {
    const [xp] = ask(
      read('xp_ledger', `select=season_id,delta,source&user_id=eq.${id}&visit_id=eq.${visit}`, id),
      read('punch_ledger', `select=visit_id,delta,reason&user_id=eq.${id}&visit_id=eq.${visit}&order=id.asc`, id),
      read('cards', `select=${CARD}&user_id=eq.${id}`, id),
      rpc('season_board', CITY, id),
    );
    const season = xp.said && xp.said[0] && xp.said[0].season_id;
    if (season) ask(read('season_totals', `select=xp&user_id=eq.${id}&season_id=eq.${season}`, id));
    ask(rpc('event_check_in', { p_visit_id: visit }, id));
  });
  home(id);
}

const cards = (id) => [
  read('cards', `select=${CARD},brands(${BRAND},cafes(${CAFE}))&user_id=eq.${id}`, id),
  read('rewards', `select=id,brand_id,cafe_id,created_at,expires_at,reward_text,redeemed_at,brands(${BRAND},cafes(${CAFE}))&user_id=eq.${id}&voided_at=is.null`, id),
  read('visits', `select=${VISIT},punch_ledger(visit_id,delta,reason)&user_id=eq.${id}&order=created_at.desc&limit=200`, id),
];
/** Before any screen: the version check, who this is, last month's result, and the chats. */
export const start = (id) =>
  timed('app opens', () =>
    ask(
      rpc('app_start', {}),
      read('users', `select=display_name,show_name,hidden_from_boards&id=eq.${id}`, id),
      rpc('season_result_to_open', CITY, id),
      rpc('my_chats', {}, id),
    ),
  );
export const home = (id) =>
  timed('Home', () =>
    ask(
      read('users', `select=display_name&id=eq.${id}`, id),
      ...cards(id),
      read('cafes', `select=${CAFE},location,status`, id),
      rpc('season_board', CITY, id),
      rpc('my_challenges', CITY, id),
      rpc('my_events', {}, id),
    ),
  );
export const map = (id) =>
  timed('Map', () =>
    ask(
      rpc('explore_cafes', {}, id),
      read('cafe_scores', 'select=cafe_id,reviews,rating,coffee,atmosphere,service,rank_in_area,rank_in_city', id),
      rpc('my_challenge_cafes', CITY, id),
    ),
  );
export const wallet = (id) => timed('Wallet', () => ask(...cards(id)));
export const communities = (id) =>
  timed('Communities', () =>
    ask(
      read('communities', `select=id,name,kind,tag,often,community_roles(user_id),community_members(user_id),community_followers(user_id)&community_roles.user_id=eq.${id}&community_members.user_id=eq.${id}&order=name.asc`, id),
      rpc('community_events', {}, id),
      rpc('my_community_request', {}, id),
      rpc('communities_meet_at', {}, id),
    ),
  );
export const hangouts = (id) => timed('Hangouts', () => ask(rpc('my_hangouts', {}, id)));
/** The three views of the tab: the app reads the other two early. */
export const leaderboard = (id) =>
  timed('Leaderboard', () => ask(rpc('season_board', CITY, id), rpc('community_board', CITY, id), rpc('my_challenges', CITY, id)));
export const eventPage = (id, event) => timed('Event page', () => ask(rpc('event_page', { p_event_id: event }, id)));
