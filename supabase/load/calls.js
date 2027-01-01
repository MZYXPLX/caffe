// The requests the app and the counter phone make, one function for each screen, as app/src/data/live asks them.
// A screen that changes what it asks changes here too.
import encoding from 'k6/encoding';
import crypto from 'k6/crypto';
import http from 'k6/http';
import { Counter, Trend } from 'k6/metrics';

const { API_URL, ANON_KEY, JWT_SECRET, SERVICE_ROLE_KEY } = __ENV;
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

/** Requests of this phone that failed so far. */
let failed = 0;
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
/** The edge function that sends the pushes asks with the server's own key. */
export function asServer(name, body) {
  const asked = request('POST', name, `rpc/${name}`, body, null);
  asked.params.headers.apikey = SERVICE_ROLE_KEY;
  asked.params.headers.Authorization = `Bearer ${SERVICE_ROLE_KEY}`;
  return asked;
}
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
        failed += 1;
        console.error(`${params.tags.name}: ${answer.status} ${answer.body || answer.error}`);
      }
      return { refused: said ? said.code : 'none', ms: answer.timings.duration };
    }
    return { said, ms: answer.timings.duration };
  });
}
/** A screen counts only when everything it asked was answered: one that fails at once is not a fast one. */
export function timed(name, run) {
  const [from, before] = [Date.now(), failed];
  const answer = run();
  if (failed === before) whole.add(Date.now() - from, { name });
  return answer;
}

const bytes = (hex) => new Uint8Array(hex.match(/../g).map((pair) => parseInt(pair, 16))).buffer;
/** The text of the QR code on that person's phone now. */
export function passOf([, device, secret]) {
  const step = new DataView(new ArrayBuffer(8));
  step.setUint32(4, Math.floor(Date.now() / 30000));
  const mac = new DataView(bytes(crypto.hmac('sha1', bytes(secret), step.buffer, 'hex')));
  const code = (mac.getUint32(mac.getUint8(19) & 15) & 0x7fffffff) % 1000000;
  return `caffe1:${device}:${String(code).padStart(6, '0')}`;
}

/** The counter phone: it reads the code, the barista sets the drinks, and the visit is recorded. */
export function scan(token, person, drinks) {
  const code = { p_shift_token: token, p_payload: passOf(person) };
  const [seen] = ask(rpc('staff_scan', code));
  const [done] = ask(rpc('staff_record_visit', { ...code, p_drinks: drinks }));
  if (seen.said && done.said) whole.add(seen.ms + done.ms, { name: 'scan to done' });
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
      rpc('my_visit_baristas', {}, id),
    );
    const season = xp.said && xp.said[0] && xp.said[0].season_id;
    if (season) ask(read('season_totals', `select=xp&user_id=eq.${id}&season_id=eq.${season}`, id));
  });
  // Every screen that is open reads again: the map is always one of them.
  map(id);
  home(id);
}

/** Links to the profile pictures in an answer, good for a minute. A phone asks for those it has no link to. */
const pictures = (...answers) => [
  ...new Set(answers.flatMap((answer) => (JSON.stringify(answer || '').match(/"picture":"[^"]+"/g) || []).map((x) => x.slice(11, -1)))),
];
function links(id, ...answers) {
  const paths = pictures(...answers);
  if (paths.length === 0) return;
  const asked = request('POST', 'links to pictures', '', { expiresIn: 60, paths }, id);
  asked.url = `${API_URL}/storage/v1/object/sign/verification-pictures`;
  ask(asked);
}

const cards = (id) => [
  read('cards', `select=${CARD},brands(${BRAND},cafes(${CAFE}))&user_id=eq.${id}`, id),
  read('rewards', `select=id,brand_id,cafe_id,created_at,expires_at,reward_text,redeemed_at,brands(${BRAND},cafes(${CAFE}))&user_id=eq.${id}&voided_at=is.null`, id),
  read('visits', `select=${VISIT},punch_ledger(visit_id,delta,reason)&user_id=eq.${id}&order=created_at.desc&limit=200`, id),
];
/** Before any screen: the version check, who this is, whether they are verified, the number on the icon and the chats. */
export const start = (id) =>
  timed('app opens', () =>
    ask(
      rpc('app_start', {}),
      read('users', `select=display_name,show_name,hidden_from_boards&id=eq.${id}`, id),
      rpc('my_verification', {}, id),
      rpc('my_badge_count', {}, id),
      rpc('my_chats', {}, id),
    ),
  );
const cafesOnTheMap = (id) => [
  rpc('explore_map', {}, id),
  read('cafe_scores', 'select=cafe_id,reviews,rating,coffee,atmosphere,service,rank_in_area,rank_in_city', id),
];
/** What is true for a minute only: asked again every minute while the screen shows. */
export const friendsOut = (id) => timed('friends at a café, each minute', () => links(id, ask(rpc('friends_at_cafes', {}, id))[0].said));
export const near = (id) =>
  timed('the map, each minute', () => {
    const [friends, around] = ask(rpc('friends_at_cafes', {}, id), rpc('hangouts_near', {}, id));
    links(id, friends.said);
    links(id, around.said);
    return around.said;
  });
/** The app opens here. The line above the map and the friends come with it. */
export const map = (id) =>
  timed('Map', () => {
    ask(...cafesOnTheMap(id), rpc('my_check_in', {}, id));
    return near(id);
  });
/** With what the map shows too: Home draws the nearest café from it. */
export const home = (id) =>
  timed('Home', () => {
    const answers = ask(
      read('users', `select=display_name&id=eq.${id}`, id),
      ...cards(id),
      read('cafes', `select=${CAFE},location,status&has_card=eq.true`, id),
      rpc('my_home', {}, id),
      ...cafesOnTheMap(id),
      rpc('my_page', {}, id),
      rpc('my_check_in', {}, id),
    );
    friendsOut(id);
    return answers;
  });
export const wallet = (id) => timed('Wallet', () => ask(...cards(id), rpc('my_visit_baristas', {}, id), rpc('my_check_in', {}, id)));
export const communities = (id) =>
  timed('Communities', () =>
    ask(
      read('communities', `select=id,name,kind,tag,often,community_roles(user_id),community_members(user_id),community_followers(user_id)&community_roles.user_id=eq.${id}&community_members.user_id=eq.${id}&order=name.asc`, id),
      rpc('community_events', {}, id),
      rpc('my_community_request', {}, id),
      rpc('communities_meet_at', {}, id),
      rpc('most_visited', {}, id),
    ),
  );
export const hangouts = (id) =>
  timed('Hangouts', () => {
    const [mine] = ask(rpc('my_hangouts', {}, id), rpc('my_verification', {}, id));
    links(id, mine.said);
    return mine.said;
  });
export const eventPage = (id, event) => timed('Event page', () => ask(rpc('event_page', { p_event_id: event }, id)));

/** The ticket on the guest's own phone. Null when they have no place. */
export const openTicket = (id, event) => timed('Ticket', () => ask(rpc('open_ticket', { p_event_id: event }, id, ['CF250']))[0].said || null);
/** Whether a host has scanned it: asked every 3 seconds, and at once when their line says so. */
export const ticketState = (id, event) => ask(rpc('ticket_state', { p_event_id: event }, id))[0].said;
/** What the host's camera reads. No caller here can see another one's phone, so it is one more code of the same guest. */
export function codeOf(id, event) {
  const [{ said }] = ask(request('POST', 'a code for the camera', 'rpc/open_ticket', { p_event_id: event }, id));
  return said && said.code;
}
export const scanTicket = (host, event, code, p_try) => rpc('scan_ticket', { p_event_id: event, p_code: code, p_try, p_let_in: false }, host);
/** The host's scanner reads a ticket, with the picture of who it is. */
export const scanned = (host, event, code, p_try) =>
  timed('scan a ticket', () => {
    const [{ said }] = ask(scanTicket(host, event, code, p_try));
    links(host, said && said.guest);
    return said || {};
  });
/** How many are here: asked every 5 seconds on every host's phone while the scanner is in front. */
export const doorCount = (host, event) => ask(rpc('event_door_count', { p_event_id: event }, host))[0].said;
export const doorList = (host, event) =>
  timed('Mark guests by hand', () => {
    const [{ said }] = ask(rpc('event_door', { p_event_id: event }, host));
    links(host, said && said.people);
    return said;
  });
export const mark = (host, event, key) => ask(rpc('mark_guest', { p_event_id: event, p_key: key, p_came: true }, host))[0].said;

export const cafePage = (id, cafe) =>
  timed('Café page', () =>
    ask(rpc('cafe_page', { p_cafe_id: cafe }, id), rpc('cafe_reviews', { p_cafe_id: cafe, p_sort: 'recent', p_limit: 3 }, id), rpc('my_check_in', {}, id)),
  );
export const search = (id, words) =>
  timed('Search', () => ask(rpc('search_cafes', { p_query: words }, id), read('cafe_scores', 'select=cafe_id,reviews,rating,coffee,atmosphere,service,rank_in_area,rank_in_city', id)));
export const friends = (id) => timed('Friends', () => links(id, ask(rpc('my_friends', {}, id), rpc('friends_at_cafes', {}, id))[0].said));
export const notices = (id) => timed('Notifications', () => ask(read('notifications', 'select=id,kind,title,body,target,created_at,read_at&order=created_at.desc&limit=100', id)));

/** "I'm at this café", and leaving. The screens that say where people are read again. */
const TOO_OFTEN = ['CF187', 'CF188', 'CF220', 'CF122', 'P0002', '55000'];
export function checkIn(id, cafe, share) {
  const p_id = globalThis.crypto.randomUUID();
  const said = timed('check in', () => ask(rpc('check_in', { p_cafe_id: cafe, p_id, p_end_hangout: false }, id, TOO_OFTEN))[0].said);
  if (!said) return null;
  cafePage(id, cafe);
  near(id);
  timed('friends may see it', () => ask(rpc('share_check_in', { p_id, p_share: share, p_answer: 1 }, id, TOO_OFTEN)));
  counted.add(1, { name: 'check-ins' });
  return p_id;
}
export function leave(id, at) {
  timed('leave the café', () => ask(rpc('leave_cafe', { p_id: at }, id)));
  ask(rpc('my_check_in', {}, id));
  near(id);
}
/** Theirs, here and now: every friend is told. */
export function startHangout(id, at) {
  const body = { p_id: globalThis.crypto.randomUUID(), p_check_in_id: at, p_title: 'Coffee, come and sit', p_people: 4, p_women_only: false };
  const said = timed('start a hangout', () => ask(rpc('start_hangout_now', body, id, TOO_OFTEN))[0].said);
  if (!said) return null;
  counted.add(1, { name: 'hangouts started' });
  near(id);
  return said.id;
}
export const hangoutPage = (id, hangout) => timed('Hangout page, every 20 s', () => links(id, ask(rpc('hangout_page', { p_hangout_id: hangout }, id, ['P0002']))[0].said));
export function askToJoin(id, hangout) {
  const [{ said }] = ask(rpc('ask_hangout', { p_hangout_id: hangout }, id, [...TOO_OFTEN, 'CF181', 'CF182', 'CF183']));
  if (said) counted.add(1, { name: 'asked to join' });
  hangouts(id);
  hangoutPage(id, hangout);
}
/** The starter looks who waits, and answers the first. */
export function answerFirst(id, hangout) {
  hangoutPage(id, hangout);
  const [{ said }] = ask(rpc('hangout_requests', { p_hangout_id: hangout }, id, ['P0002']));
  links(id, said);
  const first = said && said.waiting && said.waiting[0];
  if (!first) return;
  const [answer] = ask(rpc('answer_hangout_request', { p_hangout_id: hangout, p_person_id: first.id, p_accept: !said.full }, id, [...TOO_OFTEN, 'CF181', 'CF183']));
  if (answer.said) counted.add(1, { name: said.full ? 'declined: full' : 'accepted' });
}
