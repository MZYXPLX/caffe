// The invented people of the tour, and everything they send that ends up on the team's pages: what the app
// would do, asked of the same server functions. Somebody who acts here is signed in as that person.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { account, as, check, quoted, rest, sql, upload } from './lib.mjs';

const id = (n) => `a7000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
/** Everybody the tour made up. The rest are in supabase/seed.sql. */
export const WHO = {
  amna: id(1),
  bilal: id(2),
  danyal: id(3),
  eman: id(4),
  faris: id(5),
  hiba: id(6),
  imran: id(7),
  kiran: id(8),
  laila: id(9),
  moiz: id(10),
  nadia: id(11),
  osama: id(12),
  passer: id(13),
  zara: 'e0000000-0000-4000-8000-000000000011',
  nida: 'e0000000-0000-4000-8000-000000000013',
  hamza: 'e0000000-0000-4000-8000-000000000014',
  hina: 'e0000000-0000-4000-8000-000000000001',
};
const NAMES = {
  amna: 'Amna Tariq',
  bilal: 'Bilal Noor',
  danyal: 'Danyal Reza',
  eman: 'Eman Khalid',
  faris: 'Faris Latif',
  hiba: 'Hiba Naeem',
  imran: 'Imran Javed',
  kiran: 'Kiran Butt',
  laila: 'Laila Shah',
  moiz: 'Moiz Ansari',
  osama: 'Osama Riaz',
};
export const READERS = 'd0000000-0000-4000-8000-000000000001';
export const SHORT_STORIES = 'd1000000-0000-4000-8000-000000000001';
export const GROVE = 'c0000000-0000-4000-8000-000000000001';
export const JUNIPER = 'c0000000-0000-4000-8000-000000000002';
/** Without a punch card, so an event there is live at once. */
export const WALNUT = 'c7000000-0000-4000-8000-000000000001';

/** A plain picture with a word on it, as a jpeg. */
export async function picture(browser, word, colour) {
  const context = await browser.newContext({ viewport: { width: 480, height: 640 } });
  const page = await context.newPage();
  await page.setContent(
    `<body style="margin:0;height:100vh;display:grid;place-items:center;background:${colour};
      color:#fff;font:600 44px sans-serif">${word}</body>`,
  );
  const file = await page.screenshot({ type: 'jpeg', quality: 80 });
  await context.close();
  return file;
}

/** A silent video of a few seconds in H.264, as the app records it: mp4 on Android, mov on an iPhone. */
function video(ending) {
  const file = join(tmpdir(), `tour-video.${ending}`);
  execFileSync('ffmpeg', [
    ...['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=480x640:rate=24:duration=5'],
    ...['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an', file],
  ]);
  return readFileSync(file);
}

/** Sends a picture and a video to be verified. The two files, as storage knows them. */
async function askToVerify(browser, who, saysWoman, ending) {
  const start = JSON.parse(as(WHO[who], 'select public.start_verification()'));
  await upload(
    start.picture.bucket,
    start.picture.path,
    await picture(browser, NAMES[who], '#3E8060'),
    'image/jpeg',
  );
  await upload(
    start.video.bucket,
    start.video.path,
    video(ending),
    ending === 'mov' ? 'video/quicktime' : 'video/mp4',
  );
  as(WHO[who], `select public.send_verification('${start.id}', ${saysWoman}, 5.0)`);
  return { id: start.id, picture: start.picture.path, video: start.video.path };
}

/** The accounts. Somebody who only passes by has no name and never finished signing up. */
export function makePeople(teamPhone) {
  for (const who of Object.keys(WHO).filter((name) => WHO[name].startsWith('a7'))) {
    account(WHO[who], `${who}@example.com`, NAMES[who]);
  }
  const verified = ['danyal', 'eman', 'faris', 'hiba', 'zara', 'nida', 'hamza'];
  sql(`insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at,
         decided_at, woman)
       select u.id, array['straight', 'left', 'right'], now(), 'approved', u.id in ('${WHO.eman}', '${WHO.hiba}',
         '${WHO.zara}', '${WHO.nida}'), 8, now() - interval '9 days', now() - interval '9 days',
         u.id in ('${WHO.eman}', '${WHO.hiba}', '${WHO.zara}', '${WHO.nida}')
         from public.users u where u.id in (${verified.map((who) => `'${WHO[who]}'`).join(', ')});
       insert into private.meeting_terms_acceptances (user_id, version, adult)
       select u.id, private.meeting_terms_version(), true from public.users u
        where u.id::text like 'a7000000-%' and u.display_name is not null;
       insert into private.friends (person_a, person_b) values ('${WHO.eman}', '${WHO.faris}'),
         ('${WHO.eman}', '${WHO.hiba}');
       -- The member of the team checks verifications too. Osama only does that.
       insert into private.verification_reviewers (user_id)
       select u.id from public.users u where u.phone in ('+92${teamPhone}', '92${teamPhone}');
       insert into private.verification_reviewers (user_id) values ('${WHO.osama}');
       update public.users set display_name = 'Tour Lead' where phone in ('+92${teamPhone}', '92${teamPhone}')`);
}

/** That many days from now at 6 pm in Lahore, when every café here is open, and so many hours later. */
export function inDays(days, hours = 0) {
  const day = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  return quoted(new Date(Date.parse(`${day}T13:00:00Z`) + hours * 3_600_000).toISOString());
}

/** Everything that waits for the team. What it gives back is what the steps look for afterwards. */
export async function makeReports(browser) {
  const world = {};
  world.amna = await askToVerify(browser, 'amna', true, 'mp4');
  world.bilal = await askToVerify(browser, 'bilal', false, 'mov');

  as(
    WHO.imran,
    `select public.submit_community_request('Sunday Sketchers', 'Writing',
       'We draw and write in cafés, an hour at a time.', 'instagram.com/sunday.sketchers.example',
       '10 to 15', 'Every Sunday')`,
  );
  as(
    WHO.kiran,
    `select public.submit_community_request('Loud Nights', 'Games', 'Games until late.',
       'instagram.com/loud.nights.example', '40', 'Every Friday')`,
  );

  // A person with a photo and an answer, who planned a hangout.
  const photo = `${WHO.danyal}/11111111-1111-4111-8111-111111111111.jpg`;
  await upload('person-photos', photo, await picture(browser, 'A photo', '#5A7DB5'), 'image/jpeg');
  as(WHO.danyal, `select public.add_page_photo('${photo}', 'coffee')`);
  as(WHO.danyal, `select public.set_page_prompt('usual_order', 'Something rude about people')`);
  world.photo = sql(`select id from private.page_photos where path = '${photo}'`);
  world.hangout = JSON.parse(
    as(
      WHO.danyal,
      `select public.start_hangout('Coffee and a sale', ${inDays(2)}, 4, false, '${JUNIPER}')`,
    ),
  ).id;
  as(
    WHO.eman,
    `select public.report_hangout('${world.hangout}', 'Asks for money or sells something', 'He sells tickets.')`,
  );
  as(WHO.eman, `select public.report_page_photo('${world.photo}', 'Not their own photo', '')`);
  as(
    WHO.eman,
    `select public.report_person('${WHO.danyal}', 'Makes me feel unsafe', 'He wrote to me again and again.')`,
  );

  // A message between friends, with a photo.
  const chat = JSON.parse(as(WHO.faris, `select public.friend_chat('${WHO.eman}')`)).id;
  const say = (from, text, more = '') =>
    JSON.parse(
      as(
        from,
        `select public.send_chat_message('${chat}', gen_random_uuid(), ${quoted(text)}${more})`,
      ),
    ).id;
  say(WHO.eman, 'Are you coming on Thursday?');
  const sent = JSON.parse(as(WHO.faris, 'select public.start_chat_photo()'));
  await upload(
    'chat-photos',
    sent.path,
    await picture(browser, 'In a chat', '#C4583F'),
    'image/jpeg',
  );
  await rest('/rest/v1/rpc/finish_chat_photo', {
    team: true,
    body: { p_photo_id: sent.id, p_width: 480, p_height: 640 },
  });
  world.message = say(WHO.faris, 'You are not welcome there', `, '${sent.id}'`);
  say(WHO.eman, 'That is not kind.');
  as(WHO.eman, `select public.report_chat_message('${world.message}', 'Rude or hateful', '')`);

  as(WHO.eman, `select public.report_community('${READERS}', 'Selling or spam', '')`);
  as(
    WHO.eman,
    `select public.report_event('${SHORT_STORIES}', 'Not what it says it is', 'No books at all.')`,
  );
  as(
    WHO.eman,
    `select public.report_review('b2000000-0000-4000-8000-000000000003', 'Fake or spam', '')`,
  );
  as(
    WHO.hina,
    `select public.report_review('b2000000-0000-4000-8000-000000000002', 'Fake or spam', 'Nobody ordered that.')`,
  );
  sql(`insert into public.flags (kind, cafe_id, user_id, staff_id, detail) values
         ('large_order', '${GROVE}', '${WHO.danyal}', 'f0000000-0000-4000-8000-000000000002', '{"drinks": 12}'),
         ('same_customer', '${GROVE}', '${WHO.faris}', 'f0000000-0000-4000-8000-000000000003',
          '{"days": 5, "drinks": 9}'),
         ('check_in_burst', null, '${WHO.kiran}', null, '{"cafes": 5, "hours": 2, "days": 1}')`);

  sql(`insert into public.cafes (id, has_card, name, location, area, city, address, hours, status, building, paint)
       select '${WALNUT}', false, 'Walnut Corner', location, area, city, 'Example address', hours, 'live', 'kiosk', 'olive'
         from public.cafes where id = '${GROVE}'`);
  // Every week for a while.
  const run = JSON.parse(
    as(
      WHO.zara,
      `select public.post_event(gen_random_uuid(), '${READERS}', '${WALNUT}', 'Reading aloud',
         ${inDays(6)}, ${inDays(6, 2)}, 8, 'Bring a page.', 'open', false, false, 'weekly')`,
    ),
  ).event_ids;
  check(run.length > 2, `the run has ${run.length} events`);
  world.run = run;
  as(WHO.nida, `select public.rsvp_going('${run[0]}')`);
  as(WHO.nida, `select public.rsvp_going('${run[1]}')`);

  // Somebody with a friend and a place at an event deletes their account.
  as(WHO.hiba, `select public.rsvp_going('${SHORT_STORIES}')`);
  as(WHO.hiba, 'select public.delete_my_account()');
  check(
    sql(`select count(*) from public.users where id = '${WHO.hiba}'`) === '0',
    'Hiba is still there',
  );
  return world;
}

/** Once Zara may set a price: somebody pays twice, the host says twice that nothing came. */
export async function makePayment(browser) {
  const event = JSON.parse(
    as(
      WHO.zara,
      `select public.post_event(gen_random_uuid(), '${READERS}', '${WALNUT}', 'Paper making evening',
         ${inDays(8)}, ${inDays(8, 2)}, 8, 'Paper is included.')`,
    ),
  ).event_ids[0];
  as(
    WHO.zara,
    `select public.set_event_price('${event}', 1500, 'until_24h', '', 'easypaisa', 'Zara Malik', '03001234567')`,
  );
  as(WHO.eman, `select public.rsvp_going('${event}')`);
  let payment;
  for (const word of ['First proof', 'Second proof']) {
    payment = JSON.parse(as(WHO.eman, `select public.start_payment_proof('${event}')`));
    await upload(
      'payment-proofs',
      payment.path,
      await picture(browser, word, '#8C9452'),
      'image/jpeg',
    );
    await rest('/rest/v1/rpc/finish_payment_proof', {
      team: true,
      body: { p_payment_id: payment.id, p_path: payment.path },
    });
    as(WHO.zara, `select public.answer_payment('${payment.id}', false, 'nothing_arrived', '')`);
  }
  as(
    WHO.eman,
    `select public.report_payment('${payment.id}', 'paid_not_received', 'I paid on Monday evening.')`,
  );
  return { event, payment: payment.id };
}
