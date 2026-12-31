// The scenes of the load test. One run plays one: SCENE=rush|tonight|races|open|chat (run.sh).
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
const lastPlaces = world('last_places');
const requests = world('requests');

const guests = 58;
const once = (run, vus) => ({ executor: 'per-vu-iterations', vus, iterations: 1, maxDuration: '10m', exec: run });
export const options = {
  // As a phone: many requests at once over one connection.
  batch: 20,
  batchPerHost: 20,
  systemTags: ['name', 'status', 'method', 'scenario'],
  thresholds: { wrong: ['count<1'] },
  scenarios: {
    rush: { rush: { executor: 'constant-vus', vus: 60, duration: `${MINUTES}m`, gracefulStop: '20s', exec: 'rush' } },
    tonight: { guests: once('guest', 2 * guests), one: once('oneCounter', 1), three: once('threeCounters', 3) },
    races: { races: once('races', 1) },
    open: { open: { executor: 'constant-arrival-rate', rate: 300, timeUnit: '1m', duration: '1m', preAllocatedVUs: 200, exec: 'openTheApp' } },
    chat: { chat: once('chat', 200) },
  }[SCENE],
};

const at = (seconds) => sleep(Math.max(0, seconds - exec.instance.currentTestRunDuration / 1000));

/** 60 counters, each a scan every 20 seconds, and the phones of the people they scan. */
export function rush() {
  const { token, people: queue } = counters[(__VU - 1) % counters.length];
  if (__ITER === 0) sleep(Math.random() * 20);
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
  sleep(Math.max(0, 20 - (Date.now() - from) / 1000));
}

/**
 * An event with 40 places, all taken. In the first minute everybody opens its page and their pass. Then
 * five give up their place and the waitlist moves up, ten without one try to walk in, and the counter
 * scans 44: the 35 who still go, the five who moved up, and four who have no place.
 */
export function guest() {
  const n = exec.scenario.iterationInTest;
  const event = tonight[Math.floor(n / guests)];
  const person = event.people[n % guests];
  const [id] = person;
  const place = (n % guests) + 1;
  sleep(Math.random() * 55);
  calls.eventPage(id, event.id);
  if (place > 35 && place <= 40) {
    at(60 + (place - 35) * 20);
    calls.ask(calls.rpc('rsvp_cancel', { p_event_id: event.id }, id));
    return calls.eventPage(id, event.id);
  }
  if (place > 48) {
    at(60 + Math.random() * 240);
    calls.ask(calls.rpc('walk_in', { p_event_id: event.id }, id, ['CF013']));
    calls.eventPage(id, event.id);
  }
  if (place > 52) return;
  calls.openPass(person);
  while (exec.instance.currentTestRunDuration < 385000) {
    const [visit] = calls.lastVisits(person).filter((v) => Date.parse(v.created_at) > exec.scenario.startTime);
    if (visit) return calls.landed(person, visit.id);
    sleep(2);
  }
}
function counter(event, token, first, step) {
  const turns = [...Array(35).keys(), 40, 41, 42, 43, 44, 48, 49, 50, 51];
  for (let i = first; i < turns.length; i += step) {
    // The five who moved up come after they did.
    at(65 + Math.floor(i / step) * step * 6.8);
    const said = calls.scan(token, event.people[turns[i]], i % 3 || 1, event.id);
    if (said.status !== 'recorded') calls.wrong.add(1, { name: `event scan: ${said.status}` });
    else calls.counted.add(1, { name: `${step} counter: ${said.event.attendance ? 'came' : said.event.no_xp_reason}` });
  }
}
export const oneCounter = () => counter(tonight[0], 'load-1-1', 0, 1);
export function threeCounters() {
  const n = exec.scenario.iterationInTest;
  counter(tonight[1], `load-2-${n + 1}`, n, 3);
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
  for (const [event, person, a, b] of requests) {
    const answer = (by, said) => calls.rpc('answer_join_request', { p_event_id: event, p_user_id: person, p_answer: said }, by, ['CF018']);
    race('two organisers, one request', answer(a, 'approve'), answer(b, 'decline'), ['CF018 + declined', 'CF018 + going']);
  }
}

/** Somebody opens the app and looks at every tab. 300 people in a minute. */
export function openTheApp() {
  const [id] = people[exec.scenario.iterationInTest % people.length];
  calls.start(id);
  for (const screen of ['home', 'map', 'wallet', 'communities', 'hangouts', 'leaderboard']) {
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
