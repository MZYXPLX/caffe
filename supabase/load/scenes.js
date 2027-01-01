// The scenes of the load test. One run plays one: SCENE=rush|tonight|races|open|chat|friday (run.sh).
import { sleep } from 'k6';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';
import ws from 'k6/ws';

import * as calls from './calls.js';

const { SCENE, MINUTES = '5', API_URL, ANON_KEY } = __ENV;
const world = (key) => new SharedArray(key, () => JSON.parse(open(__ENV.WORLD))[key]);
const counters = world('counters');
const people = world('people');
const chats = world('chats');
const tonight = world('tonight');
const [door] = world('door');
const lastPlaces = world('last_places');
const requests = world('requests');
const crowd = world('crowd');
const cafes = world('cafes');
const hangoutIds = world('hangouts');
const chatIds = world('group_chats');

/** Friday evening once is 300 phones and 20 counters. TIMES=2 is twice as many of everything: phones, hangouts, counters. */
const TIMES = Number(__ENV.TIMES || 1);
const PHONES = 300 * TIMES;

const guests = 58;
/** How long the scene `tonight` takes, in seconds. */
const TONIGHT = 270;
const once = (run, vus) => ({ executor: 'per-vu-iterations', vus, iterations: 1, maxDuration: '10m', exec: run });
export const options = {
  // As a phone: many requests at once over one connection.
  batch: 20,
  batchPerHost: 20,
  systemTags: ['name', 'status', 'method', 'scenario'],
  thresholds: { wrong: ['count<1'] },
  scenarios: {
    rush: { rush: { executor: 'constant-vus', vus: 60, duration: `${MINUTES}m`, gracefulStop: '20s', exec: 'rush' } },
    tonight: {
      guests: once('guest', 2 * guests),
      hosts: once('host', 4),
      counters: once('eventCounter', 2),
      beside: { executor: 'constant-vus', vus: 40, duration: `${TONIGHT - 20}s`, gracefulStop: '20s', exec: 'beside' },
    },
    races: { races: once('races', 1) },
    open: { open: { executor: 'constant-arrival-rate', rate: 300, timeUnit: '1m', duration: '1m', preAllocatedVUs: 200, exec: 'openTheApp' } },
    chat: { chat: once('chat', 200) },
    friday: {
      phones: { executor: 'constant-vus', vus: PHONES, duration: `${MINUTES}m`, gracefulStop: '30s', exec: 'phone' },
      counters: { executor: 'constant-vus', vus: Math.min(60, 20 * TIMES), duration: `${MINUTES}m`, gracefulStop: '30s', exec: 'fridayCounter' },
      pushes: { executor: 'constant-vus', vus: 1, duration: `${MINUTES}m`, gracefulStop: '10s', exec: 'pushSender' },
    },
  }[SCENE],
};

/** Which one of its scenario this caller is, from 0: the first turn of each says so. */
let slot = null;
const place = () => (slot ??= exec.scenario.iterationInTest);
const at = (seconds) => sleep(Math.max(0, seconds - exec.instance.currentTestRunDuration / 1000));

/** 60 counters, each a scan every 20 seconds, and the phones of the people they scan. */
export const rush = () => scanOne(20);
function scanOne(seconds) {
  const { token, people: queue } = counters[place() % counters.length];
  if (__ITER === 0) sleep(Math.random() * seconds);
  const from = Date.now();
  const person = queue[(__ITER + Number(__ENV.FROM || 0)) % queue.length];
  calls.openPass(person);
  for (let i = 0; i < 3; i++) {
    sleep(2);
    calls.lastVisits(person);
  }
  const { status, visit_id: visit } = calls.scan(token, person, 1 + (__ITER % 3));
  if (status !== 'recorded') {
    calls.wrong.add(1, { name: `scan: ${status}` });
  } else {
    calls.landed(person, visit);
    // One in thirty was a mistake.
    if ((__VU + __ITER) % 30 === 0) calls.ask(calls.rpc('staff_undo_visit', { p_shift_token: token, p_visit_id: visit }));
  }
  sleep(Math.max(0, seconds - (Date.now() - from) / 1000));
}

const sinceStart = () => exec.instance.currentTestRunDuration / 1000;
/** The order at the door, as places from 0: 33 who had one, then the five who moved up. */
const TURNS = [...Array(33).keys(), 40, 41, 42, 43, 44];
/** When the ticket of this turn is read. The two hosts of an event read at the same moment. */
const turnAt = (turn) => 65 + Math.floor(turn / 2) * 8;

/**
 * The door of two events with 40 places each, all taken. In the first minute everybody opens the event's page, and who has a place
 * their ticket. Five give up their place and the waitlist moves up, ten without one try to walk in. Each event has two hosts, who
 * scan on their own phones: one guest every 8 seconds each, 38 in all, and the last two are marked by hand. At café 2 the first
 * 3 drinks of a guest get 2 punches.
 */
export function guest() {
  const n = exec.scenario.iterationInTest;
  const event = tonight[Math.floor(n / guests)];
  const [id] = event.people[n % guests];
  const place = (n % guests) + 1;
  sleep(Math.random() * 55);
  calls.eventPage(id, event.id);
  if (place > 35 && place <= 40) {
    at(60 + (place - 35) * 20);
    calls.ask(calls.rpc('rsvp_cancel', { p_event_id: event.id }, id));
    calls.eventPage(id, event.id);
  } else if (place > 48) {
    at(60 + Math.random() * 180);
    calls.ask(calls.rpc('walk_in', { p_event_id: event.id }, id, ['CF013']));
    calls.eventPage(id, event.id);
    if (calls.openTicket(id, event.id)) calls.wrong.add(1, { name: 'a ticket without a place' });
  } else if (place <= 45) {
    // Who moved up reads it in a notice, and all five did by now.
    if (place > 40) at(170 + Math.random() * 10);
    ticketInFront(id, event.id);
  }
}
/** The app is open with the ticket in front: one line, and `ticket_state` every 3 seconds until a host has scanned it. */
function ticketInFront(id, event) {
  let [ready, inside] = [false, false];
  const comeIn = (at_, how) => {
    inside = true;
    calls.whole.add(Date.now() - Date.parse(at_), { name: "scan to You're in" });
    calls.counted.add(1, { name: `You're in: ${how}` });
    calls.eventPage(id, event);
    calls.home(id);
  };
  const open = () => {
    if (inside) return;
    const said = calls.openTicket(id, event);
    ready = !!said && said.state === 'ready';
    if (said && said.state === 'in') comeIn(said.at, 'instead of the next code');
  };
  const look = (how) => {
    if (!ready || inside) return;
    const said = calls.ticketState(id, event);
    if (said && said.in) comeIn(said.at, how);
  };
  const steps = [[0.1, open, 120], [3, () => look('by asking'), 3]];
  appOpen(id, TONIGHT - sinceStart(), steps, ({ what, event_id: about }) => what === 'ticket' && about === event && look('told on their line'));
  if (!inside) calls.wrong.add(1, { name: "never You're in" });
}

/** Two hosts for each event, the scanner in front. */
export function host() {
  const n = exec.scenario.iterationInTest;
  const { id: event, hosts, people: all } = tonight[Math.floor(n / 2)];
  const own = n % 2;
  const me = hosts[own];
  const expect = (said, status, what) => {
    if (said.status !== status) calls.wrong.add(1, { name: `${what}: ${said.status}` });
    else calls.counted.add(1, { name: `${what}: ${status}` });
  };
  const read = (turn) => {
    const code = calls.codeOf(all[TURNS[turn]][0], event);
    const p_try = globalThis.crypto.randomUUID();
    expect(calls.scanned(me, event, code, p_try), 'in', 'a ticket');
    // One in ten: the answer was lost and the phone asks again. Another one: the ticket is still in front of the camera.
    if (turn % 10 === 9) expect(calls.scanned(me, event, code, p_try), 'in', 'asked again');
    if (turn % 10 === 4) expect(calls.scanned(me, event, code, globalThis.crypto.randomUUID()), 'used', 'read twice');
  };
  sleep(5 + own * 3);
  calls.eventPage(me, event);
  const from = sinceStart();
  const steps = [[5, () => calls.doorCount(me, event), 5]];
  for (let turn = own; turn < TURNS.length; turn += 2) steps.push([turnAt(turn) - from, () => read(turn)]);
  // The first host marks who has no phone with them, and then everybody with a place is here.
  if (own === 0) {
    steps.push([225 - from, () => {
      const { people: listed } = calls.doorList(me, event) || { people: [] };
      const missing = listed.filter((x) => !x.how);
      if (missing.length !== 2) calls.wrong.add(1, { name: `by hand: ${missing.length} not scanned` });
      for (const { key } of missing) if (calls.mark(me, event, key)) calls.counted.add(1, { name: 'marked by hand' });
      const { here, guests: places } = calls.doorCount(me, event) || {};
      if (here !== 40 || places !== 40) calls.wrong.add(1, { name: `here: ${here} of ${places}` });
    }]);
  }
  appOpen(me, TONIGHT - from, steps, () => undefined);
}

/** The counter of each café: three who order before a host has scanned them, then everybody 12 seconds after. */
export function eventCounter() {
  const n = exec.scenario.iterationInTest;
  const { people: all } = tonight[n];
  const early = [30, 31, 32];
  const orders = [...early.map((turn, i) => [60 + i * 3, turn]), ...TURNS.map((_, turn) => [turnAt(turn) + 12, turn]).filter(([, turn]) => !early.includes(turn))];
  for (const [when, turn] of orders) {
    const person = all[TURNS[turn]];
    const drinks = 1 + (turn % 5);
    at(when);
    calls.openPass(person);
    const said = calls.scan(`load-${n + 1}-1`, person, drinks);
    // Only café 2 gives a double punch, and only to who was scanned: 5 drinks are 8 punches.
    const doubled = n === 1 && !early.includes(turn) ? Math.min(3, drinks) : 0;
    if (said.status !== 'recorded') calls.wrong.add(1, { name: `an order at an event: ${said.status}` });
    else if (said.punches_added !== drinks + doubled) calls.wrong.add(1, { name: `${drinks} drinks: ${said.punches_added} punches` });
    else calls.counted.add(1, { name: `an order at an event: ${doubled ? 'with 2 punches for a drink' : 'as usual'}` });
    if (said.visit_id) calls.landed(person, said.visit_id);
  }
}

/** Meanwhile 40 people look what is on: the Communities tab, then one of the two events. */
export function beside() {
  if (__ITER === 0) sleep(Math.random() * 15);
  const [id] = people[(place() * 25 + __ITER) % people.length];
  calls.communities(id);
  sleep(3 + Math.random() * 4);
  calls.eventPage(id, tonight[place() % 2].id);
  sleep(8 + Math.random() * 8);
}

/** Two at the same moment. Each time one of the two outcomes, and nothing in between. */
export function races() {
  const race = (name, a, b, good) => {
    const both = calls.ask(a, b).map((x) => (x.said && x.said.status ? x.said : { status: x.refused }));
    const seen = both.map((x) => (x.repeat ? 'repeat' : x.status)).sort().join(' + ');
    calls.counted.add(1, { name: `${name}: ${seen}` });
    if (!good.includes(seen)) calls.wrong.add(1, { name });
  };
  const record = (token, person) => calls.rpc('staff_record_visit', { p_shift_token: token, p_payload: calls.passOf(person), p_drinks: 2 });
  for (let n = 0; n < 20; n++) {
    const people = counters[n].people;
    race('one code, two counters of a café', record(`load-${n + 1}-1`, people[39]), record(`load-${n + 1}-2`, people[39]), ['recorded + repeat']);
    race('one code, two cafés', record(`load-${n + 1}-1`, people[38]), record(`load-${n + 21}-1`, people[38]), ['code_used + recorded']);
  }
  for (const [event, a, b] of lastPlaces)
    race('the last place', calls.rpc('rsvp_going', { p_event_id: event }, a), calls.rpc('rsvp_going', { p_event_id: event }, b), ['going + waitlist']);
  // One ticket in front of two hosts, and one reading whose answer was asked for twice at once.
  door.people.slice(0, 30).forEach((person, n) => {
    const [first, second] = [globalThis.crypto.randomUUID(), globalThis.crypto.randomUUID()];
    const code = calls.codeOf(person, door.id);
    const read = (by, p_try) => calls.scanTicket(door.hosts[by], door.id, code, p_try);
    if (n < 20) race('one ticket, two hosts', read(0, first), read(1, second), ['in + used']);
    else race('one reading, asked twice', read(0, first), read(0, first), ['in + in']);
  });
  for (const [event, person, a, b] of requests) {
    const answer = (by, said) => calls.rpc('answer_join_request', { p_event_id: event, p_user_id: person, p_answer: said }, by, ['CF018']);
    race('two organisers, one request', answer(a, 'approve'), answer(b, 'decline'), ['CF018 + declined', 'CF018 + going']);
  }
}

/** Somebody opens the app and looks at every tab. 300 people in a minute. */
export function openTheApp() {
  const [id] = people[exec.scenario.iterationInTest % people.length];
  calls.start(id);
  for (const screen of ['map', 'home', 'wallet', 'communities', 'hangouts']) {
    calls[screen](id);
    sleep(1);
  }
}

/** 100 pairs of friends with the app open, each person writing every 10 seconds for two minutes: 20 messages a second. */
export function chat() {
  const n = exec.scenario.iterationInTest;
  const [chatId, a, b] = chats[Math.floor(n / 2)];
  const [me, friend] = n % 2 ? [b, a] : [a, b];
  const answer = calls.ask(calls.rpc('chat_page', { p_chat_id: chatId, p_before: null, p_limit: 50 }, me))[0];
  let rev = answer.said ? answer.said.chat.rev : 0;
  const topic = `realtime:chat:${me}`;
  const url = `${API_URL.replace('http', 'ws')}/realtime/v1/websocket?apikey=${ANON_KEY}&vsn=1.0.0`;
  ws.connect(url, { tags: { name: 'line' } }, (socket) => {
    const say = (to, event, payload, ref) => socket.send(JSON.stringify({ topic: to, event, payload, ref, join_ref: ref }));
    const join = (to, ref) =>
      say(to, 'phx_join', { config: { private: true, broadcast: { self: false }, presence: { key: '' }, postgres_changes: [] }, access_token: calls.tokenOf(me) }, ref);
    const from = Date.now();
    socket.on('open', () => {
      join(topic, '1');
      // Somebody else's line: it has to be refused.
      if (n % 20 === 0) join(`realtime:chat:${friend}`, '2');
      socket.setInterval(() => say('phoenix', 'heartbeat', {}, null), 25000);
    });
    socket.on('error', (e) => calls.wrong.add(1, { name: `line: ${e.error()}` }));
    socket.on('message', (text) => {
      const { event, payload, ref, topic: about } = JSON.parse(text);
      if (event === 'phx_reply' && ref === '2') {
        if (payload.status === 'ok') calls.wrong.add(1, { name: "somebody else's line" });
        else calls.counted.add(1, { name: "somebody else's line: refused" });
      } else if (event === 'phx_reply' && ref === '1') {
        if (payload.status !== 'ok') return calls.wrong.add(1, { name: `own line: ${JSON.stringify(payload.response)}` });
        calls.whole.add(Date.now() - from, { name: 'line opens' });
        write();
      } else if (event === 'broadcast') {
        const { what, chat_id: about_chat } = payload.payload;
        if (about !== topic || about_chat !== chatId) return calls.wrong.add(1, { name: 'a signal for somebody else' });
        if (what !== 'messages') return undefined;
        const heard = Date.now();
        const [{ said }] = calls.ask(calls.rpc('chat_changes', { p_chat_id: chatId, p_since: rev }, me));
        if (!said) return undefined;
        rev = said.chat.rev;
        for (const message of said.messages.filter((m) => !m.mine)) {
          calls.counted.add(1, { name: 'messages heard' });
          calls.whole.add(heard - Date.parse(message.at), { name: 'message to signal' });
          calls.whole.add(Date.now() - Date.parse(message.at), { name: 'message to screen' });
          calls.ask(calls.rpc('mark_chat_read', { p_chat_id: chatId, p_seq: message.seq }, me));
        }
      }
      return undefined;
    });
    function write() {
      let left = 12;
      const send = () => {
        if (left-- <= 0) return;
        const body = { p_chat_id: chatId, p_client_id: crypto.randomUUID(), p_text: 'See you at six, the table by the window?' };
        if (calls.ask(calls.rpc('send_chat_message', body, me))[0].said) calls.counted.add(1, { name: 'messages sent' });
      };
      socket.setTimeout(() => {
        send();
        socket.setInterval(send, 10000);
      }, 5000 + n * 50);
    }
    socket.setTimeout(() => socket.close(), 145000);
  });
}

// Friday evening, 8 to 11 pm (friday.sql puts everybody in place; docs/LOAD.md has every number and why).

/**
 * The app's own line, open as long as the app is: signals about this person's chats come over it. `steps` are what they do,
 * as [seconds since the app opened, what]. While one runs the line waits, as short as a request takes.
 */
function appOpen(me, seconds, steps, hear) {
  const topic = `realtime:chat:${me}`;
  ws.connect(`${API_URL.replace('http', 'ws')}/realtime/v1/websocket?apikey=${ANON_KEY}&vsn=1.0.0`, { tags: { name: 'line' } }, (socket) => {
    const say = (to, event, payload, ref) => socket.send(JSON.stringify({ topic: to, event, payload, ref, join_ref: ref }));
    const from = Date.now();
    let listSoon = false;
    socket.on('open', () => {
      say(topic, 'phx_join', { config: { private: true, broadcast: { self: false }, presence: { key: '' }, postgres_changes: [] }, access_token: calls.tokenOf(me) }, '1');
      socket.setInterval(() => say('phoenix', 'heartbeat', {}, null), 25000);
    });
    socket.on('error', (e) => calls.wrong.add(1, { name: `line: ${e.error()}` }));
    socket.on('message', (text) => {
      const { event, payload, ref } = JSON.parse(text);
      if (event === 'phx_reply' && ref === '1') {
        if (payload.status !== 'ok') calls.wrong.add(1, { name: `own line: ${JSON.stringify(payload.response)}` });
        else calls.whole.add(Date.now() - from, { name: 'line opens' });
      }
      // A line that the server closes hears nothing any more. The app opens it again.
      if (event === 'phx_close' || event === 'phx_error' || (event === 'system' && payload.status !== 'ok')) {
        calls.wrong.add(1, { name: `line: ${event} ${(payload && payload.message) || ''}`.slice(0, 90) });
      }
      if (event !== 'broadcast') return;
      calls.counted.add(1, { name: 'signals heard' });
      const { what } = payload.payload;
      if (hear) return hear(payload.payload);
      // A chat they are not looking at: the list of chats is read again, once for all that came together.
      if ((what === 'messages' || what === 'chat') && !listSoon) {
        listSoon = true;
        socket.setTimeout(() => {
          listSoon = false;
          calls.ask(calls.rpc('my_chats', {}, me));
        }, 250);
      }
    });
    const every = (at, seconds_, run) => socket.setTimeout(() => (run(), socket.setInterval(run, seconds_ * 1000)), at * 1000);
    for (const [at, run, again] of steps) again ? every(at, again, run) : socket.setTimeout(run, Math.max(1, at * 1000));
    socket.setTimeout(() => socket.close(), seconds * 1000);
  });
}

const END = Number(MINUTES) * 60;
const left = () => END - exec.instance.currentTestRunDuration / 1000;
/** Each thousand people know each other: 40 hangouts of five are their first 200, the other 800 come after. */
export function phone() {
  const [part, own] = [place() % TIMES, Math.floor(place() / TIMES)];
  const mine = crowd[part];
  // Everybody opens the app within the first 45 seconds.
  if (__ITER === 0) sleep((place() / PHONES) * 45);
  if (left() < 20) return sleep(left());
  if (own < 120) return inTheChat(mine[(own % 40) * 5 + Math.floor(own / 40)], part * 40 + (own % 40), own < 40);
  // Two of each five have the app open and not the chat. When they close it, others open it.
  const k = own - 120 + 180 * __ITER;
  const person = k < 80 ? mine[(k % 40) * 5 + 3 + Math.floor(k / 40)] : mine[200 + ((k - 80) % 800)];
  return lookAround(person, k);
}

/** Three of the five write in the hangout's chat, each a message every 24 seconds. The starter also answers who asks. */
function inTheChat([id], group, starter) {
  const [hangout, chat] = [hangoutIds[group], chatIds[group]];
  let rev = 0;
  let [typed, listSoon] = [false, false];
  // The number of the message that the signal is about. A late signal is about the message itself, a lost one was about an older message.
  const change = (signal) => {
    // The chat is not on screen yet: it is read when it opens.
    if (!rev) return;
    const [{ said }] = calls.ask(calls.rpc('chat_changes', { p_chat_id: chat, p_since: rev }, id));
    if (!said) return;
    rev = said.chat.rev;
    const theirs = said.messages.filter((m) => !m.mine);
    for (const message of theirs) {
      const took = Date.now() - Date.parse(message.at);
      calls.counted.add(1, { name: 'messages heard' });
      calls.whole.add(took, { name: 'message to screen' });
      if (took > 5000) console.info(`late ${JSON.stringify({ group, starter, took, seq: message.seq, signal, rev, by: message.by || message.member, all: said.messages.length, at: Math.round(exec.instance.currentTestRunDuration / 1000) })}`);
    }
    if (theirs.length) calls.ask(calls.rpc('mark_chat_read', { p_chat_id: chat, p_seq: Math.max(...theirs.map((m) => m.seq)) }, id));
  };
  const write = () => {
    if (typed) {
      const body = { p_chat_id: chat, p_client_id: globalThis.crypto.randomUUID(), p_text: 'The table by the window, come over' };
      if (calls.ask(calls.rpc('send_chat_message', body, id))[0].said) calls.counted.add(1, { name: 'messages sent' });
    } else calls.ask(calls.rpc('chat_typing', { p_chat_id: chat }, id));
    typed = !typed;
  };
  const steps = [
    [0, () => calls.start(id)],
    [0.1, () => calls.map(id)],
    [4, () => {
      const [{ said }] = calls.ask(calls.rpc('chat_page', { p_chat_id: chat, p_before: null, p_limit: 50 }, id));
      rev = said ? said.chat.rev : 0;
    }],
    [4.2, () => calls.ask(calls.rpc('set_chat_open', { p_chat_id: chat, p_open: true }, id)), 30],
    [6 + Math.random() * 12, write, 12],
  ];
  if (starter) steps.push([10 + Math.random() * 10, () => calls.answerFirst(id, hangout), 20]);
  appOpen(id, left(), steps, ({ what, chat_id: about, rev: signalRev }) => {
    if (about === chat) return what === 'messages' && change(signalRev);
    // Another of their chats: the list of chats is read again, as in lookAround.
    if (!listSoon) calls.ask(calls.rpc('my_chats', {}, id));
    listSoon = true;
    return undefined;
  });
}
/** Somebody opens the app for two to four minutes. What they came for goes by turns of ten. */
function lookAround([id, , , verified], k) {
  const cafe = () => cafes[Math.floor(Math.random() * cafes.length)];
  const seconds = Math.min(left() - 3, 120 + Math.random() * 120);
  let [at, around, hangout] = [null, null, null];
  const steps = [
    [0, () => calls.start(id)],
    [0.1, () => (around = calls.map(id))],
    // What the next tab shows is read early.
    [2.5, () => calls.communities(id)],
    [60, () => calls.near(id), 60],
  ];
  const go = (...more) => steps.push(...more);
  const turn = (k * 7) % 10;
  if (turn < 3) {
    // Three in ten say that they are at a café. Of those, the first starts a hangout there if they are verified. Half leave.
    go([12, () => calls.cafePage(id, cafe())], [18, () => (at = calls.checkIn(id, cafe(), turn < 2))]);
    if (turn === 0 && verified) {
      go([28, () => (hangout = at && calls.startHangout(id, at))], [40, () => hangout && calls.answerFirst(id, hangout), 20]);
    }
    go([50, () => calls.home(id)]);
    if (k % 2) go([seconds - 5, () => at && calls.leave(id, at)]);
  } else if (turn < 5) {
    // Two in ten look for company, and ask to join the first that is on now and has a place.
    go([12, () => calls.hangouts(id)]);
    go([20, () => {
      const open = ((around && around.hangouts) || []).filter((h) => h.now && h.button && h.button.kind === 'ask');
      if (open.length) hangout = open[k % open.length].id;
      if (hangout) calls.askToJoin(id, hangout);
    }]);
    go([40, () => hangout && calls.hangoutPage(id, hangout), 20]);
  } else if (turn < 7) go([10, () => calls.home(id)], [25, () => calls.wallet(id)], [45, () => calls.communities(id)], [70, () => calls.map(id)]);
  else if (turn < 8) go([10, () => calls.home(id)], [20, () => calls.friends(id)], [40, () => calls.notices(id)]);
  else if (turn < 9) go([10, () => calls.cafePage(id, cafe())], [30, () => calls.cafePage(id, cafe())], [50, () => calls.cafePage(id, cafe())]);
  else go([10, () => calls.search(id, 'hon')], [12, () => calls.search(id, 'honey')], [20, () => calls.cafePage(id, cafe())], [40, () => calls.home(id)]);
  appOpen(id, seconds, steps.filter(([when]) => when < seconds - 1));
}

/** Twenty counters, each somebody every 30 seconds. */
export const fridayCounter = () => scanOne(30);

/** The edge function that hands the pushes to Expo, in one row: Expo answers here after a third of a second. */
export function pushSender() {
  const [{ said }] = calls.ask(calls.asServer('claim_pushes', { p_limit: 100 }));
  if (!said || said.pushes.length === 0) return sleep(1);
  sleep(0.35);
  calls.ask(calls.asServer('report_pushes', { p_run: said.run, p_results: said.pushes.map(({ id }) => ({ id, result: 'sent', ticket: `load-${id}` })) }));
  for (const push of said.pushes) calls.counted.add(1, { name: `push: ${push.data.kind}` });
  return undefined;
}
