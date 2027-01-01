// Cafés and their staff, communities and those who run them, and events.

import {
  ADMIN,
  as,
  both,
  card,
  check,
  go,
  gone,
  loaded,
  OLD_WORDS,
  press,
  quoted,
  rest,
  row,
  sees,
  shot,
  sql,
  step,
  upload,
} from './lib.mjs';
import { GROVE, inDays, picture, READERS, SHORT_STORIES, WALNUT, WHO } from './world.mjs';

const count = (query) => Number(sql(`select count(*) from ${query}`));
const refuses = (run) => {
  try {
    run();
    return false;
  } catch {
    return true;
  }
};

export async function places(browser, page, world, asker) {
  await step('a brand, with mistakes first', page, async () => {
    await go(page, '/brands/new');
    await page.getByLabel('Card slots').fill('40');
    await page.locator('main form button[type="submit"]').click();
    await sees(page, 'Card slots must be a whole number');
    await both(page, 'brand-new-wrong');
    await page.getByLabel('Name', { exact: true }).fill('Copper Test');
    await page.getByLabel('Card slots').fill('7');
    await page.getByLabel('Reward text').fill('7 punches = 1 free drink');
    await page.locator('main form button[type="submit"]').dblclick();
    await page.waitForURL(/\/brands(\/[0-9a-f-]{36})?$/);
    check(
      count(`public.brands where name = 'Copper Test' and card_slots = 7`) === 1,
      'not one brand',
    );
  });

  await step('add a café with a card', page, async () => {
    await go(page, '/cafes/new');
    await page.getByLabel('Brand', { exact: true }).selectOption({ label: 'Copper Test' });
    await page.getByLabel('Name', { exact: true }).fill('Copper Test Model Town');
    await page.getByLabel('Area', { exact: true }).fill('Model Town');
    await page.getByLabel('Latitude').fill('north');
    await page.getByLabel('Longitude').fill('74.3256');
    await page.getByLabel('Building', { exact: true }).selectOption('kiosk');
    await page.getByLabel('Colour', { exact: true }).selectOption('denim');
    await page.getByLabel('Status', { exact: true }).selectOption('live');
    await press(page, 'Add café');
    await page.locator('[aria-invalid="true"]').first().waitFor();
    await both(page, 'cafe-new-wrong');
    check(
      (await page.getByLabel('Building', { exact: true }).inputValue()) === 'kiosk',
      'what was chosen is gone after a mistake',
    );
    await page.getByLabel('Latitude').fill('31.4834');
    // Pressed twice, one café.
    await page.getByRole('button', { name: 'Add café', exact: true }).dblclick();
    await page.waitForURL(/\/cafes\/[0-9a-f-]{36}/);
    await sees(page, 'Copper Test, since');
    await sees(page, 'No staff yet.');
    await both(page, 'cafe-with-card');
    check(
      count(`public.cafes where name = 'Copper Test Model Town' and has_card`) === 1,
      'not one café',
    );
  });

  await step('a card for the café that had none, later', page, async () => {
    const kettle = sql(`select id from public.cafes where name = 'Tin Kettle Test'`);
    sql(
      `update public.users set display_name = 'Sana Qureshi' where phone in ('+923000000003', '923000000003')`,
    );
    await rest('/rest/v1/rpc/ask_for_card', { token: asker, body: { p_cafe_id: kettle } });
    as(WHO.nida, `select public.ask_for_card('${kettle}')`);
    await go(page, `/cafes/${kettle}`);
    await sees(page, '2 people asked for one in the app.');
    await page.getByRole('link', { name: 'Give a punch card' }).click();
    await page.waitForURL(/give-card/);
    await sees(page, '2 people will be told.');
    const asked = await page.locator('main').innerText();
    check(!/Sana|Nida/.test(asked), 'the page names who asked');
    await page.getByLabel('Brand name').fill('Tin Kettle');
    await page.getByLabel('Card slots').fill('8');
    await page.getByLabel('Reward text').fill('8 punches = 1 free drink');
    await page.getByRole('button', { name: 'Give the punch card' }).dblclick();
    await page.waitForURL(/told=2/);
    await sees(page, '2 people were told.');
    check(!/Sana|Nida/.test(await page.locator('main').innerText()), 'the café names who asked');
    await both(page, 'kettle-has-a-card');
    check(
      count(`public.notifications where title like '%Tin Kettle%' or body like '%Tin Kettle%'`) ===
        2,
      'not two notices',
    );
  });

  await step('an owner through a one-time link', page, async () => {
    await go(page, `/cafes/${GROVE}`);
    await press(page, 'Make a one-time link');
    await page.locator('[aria-invalid="true"]').first().waitFor();
    await page.getByLabel("Owner's name").fill('Hina Saleem');
    await press(page, 'Make a one-time link');
    await sees(page, 'Someone at this café already has that name.');
    await shot(page, 'owner-link-name-taken');
    await page.getByLabel("Owner's name").fill('Laila Shah');
    await page.getByRole('button', { name: 'Make a one-time link' }).dblclick();
    const code = (await page.locator('.made-link code').nth(1).innerText()).trim();
    await both(page, 'owner-link');
    check(count(`private.role_links where name = 'Laila Shah'`) === 1, 'not one link');
    check(
      count(`private.role_links where code_hash::text like '%${code}%'`) === 0,
      'the code is kept',
    );

    as(WHO.laila, `select public.use_role_link(${quoted(code)})`);
    check(
      refuses(() => as(WHO.moiz, `select public.use_role_link(${quoted(code)})`)),
      'the code worked twice',
    );
    await go(page, `/cafes/${GROVE}`);
    const line = await row(page, 'Laila Shah').first().innerText();
    check(line.includes('Owner') && line.includes('Not set'), `the line says: ${line}`);
    await row(page, 'By Laila Shah').waitFor();
    check(!(await page.locator('main').innerText()).includes(code), 'the code can still be read');

    await page.getByLabel("Owner's name").fill('Not needed');
    await press(page, 'Make a one-time link');
    await row(page, 'Not needed').getByRole('button', { name: 'Withdraw' }).click();
    await row(page, 'Not needed').getByText('Withdrawn', { exact: true }).waitFor();
  });

  await step('a barista with a PIN', page, async () => {
    await press(page, 'Add barista');
    await page.locator('[aria-invalid="true"]').first().waitFor();
    await page.getByLabel('Name on the counter phone').fill('Noor A');
    await page.getByRole('button', { name: 'Add barista' }).dblclick();
    await sees(page, 'Noor A added. Set their PIN in the staff list.');
    check(count(`public.cafe_staff where display_name = 'Noor A'`) === 1, 'not one Noor A');
    const pin = page.getByLabel('New PIN for Noor A');
    await pin.fill('12');
    await press(row(page, 'Noor A'), 'Set PIN');
    await sees(page, 'A PIN is exactly 4 digits.');
    await pin.fill('4821');
    await press(row(page, 'Noor A'), 'Set PIN');
    await row(page, 'Noor A').getByRole('button', { name: 'Reset PIN' }).waitFor();
    await both(page, 'grove-staff');
    check(
      sql(`select p.pin_hash = extensions.crypt('4821', p.pin_hash) from private.staff_pins p
             join public.cafe_staff s on s.id = p.cafe_staff_id where s.display_name = 'Noor A'`) ===
        't',
      'the PIN does not work',
    );

    await row(page, 'Noor A').getByRole('link', { name: 'Edit' }).click();
    await page.waitForURL(/\/staff\//);
    await both(page, 'staff-edit');
    await page.getByLabel('Name on the counter phone').first().fill('Noor B');
    await press(page, 'Save');
    await page.waitForURL(`${ADMIN}/cafes/${GROVE}`);
    await press(row(page, 'Noor B'), 'Remove');
    await row(page, 'Noor B').getByRole('button', { name: 'Add back' }).waitFor();
    check(
      count(`public.cafe_staff where display_name = 'Noor B' and removed_at is not null`) === 1,
      'Noor B still works there',
    );
    await go(page, `/cafes/${GROVE}`);
    await press(row(page, 'Noor B'), 'Add back');
    await row(page, 'Noor B').getByRole('button', { name: 'Remove' }).waitFor();
  });

  await step('an organiser through a one-time link', page, async () => {
    await go(page, `/communities/${READERS}`);
    await page.getByLabel('Name shown', { exact: true }).fill('Moiz A');
    await page.getByLabel('Role', { exact: true }).selectOption('co-host');
    await press(page, 'Make a one-time link');
    const code = (await page.locator('.made-link code').nth(1).innerText()).trim();
    as(WHO.moiz, `select public.use_role_link(${quoted(code)})`);
    await go(page, `/communities/${READERS}`);
    await sees(page, 'This community has three, the most it can have.');
    const line = row(page, 'Moiz A').first();
    check((await line.innerText()).includes('Co-host'), 'Moiz is not a co-host');
    await press(line, 'Make organiser');
    await row(page, 'Moiz A').first().getByRole('button', { name: 'Make co-host' }).waitFor();
    await both(page, 'community');
    await press(row(page, 'Moiz A').first(), 'Remove');
    await sees(page, 'They add themselves with a one-time link');
    check(
      count(`public.community_roles where user_id = '${WHO.moiz}'`) === 0,
      'Moiz still runs it',
    );
    check(
      count(`public.community_members where user_id = '${WHO.moiz}'`) === 1,
      'Moiz is no member',
    );
  });

  await step('a photo of a community taken off', page, async () => {
    const { path } = JSON.parse(
      as(WHO.zara, `select public.start_community_picture('${READERS}', 'photo')`),
    );
    await upload(
      'community-pictures',
      path,
      await picture(browser, 'Our table', '#C2A038'),
      'image/jpeg',
    );
    // Said by the server once the file is there, for the organiser who added it.
    sql(`update private.community_pictures set stored_at = now() where path = '${path}'`);
    as(
      WHO.zara,
      `select public.save_community_page('${READERS}', p_photos => array['${path}'], p_had => '{}')`,
    );
    await go(page, `/communities/${READERS}`);
    await loaded(card(page, 'Mark and photos'));
    await page.locator('summary', { hasText: 'Remove photo' }).click();
    await press(card(page, 'Mark and photos'), 'Remove photo');
    await page.locator('[aria-invalid="true"]').first().waitFor();
    await page.getByLabel('Reason').fill('It shows a stranger.');
    await press(card(page, 'Mark and photos'), 'Remove photo');
    await sees(page, 'It shows a stranger.');
    check(
      count(`private.community_pictures where path = '${path}' and removed_at is not null`) === 1,
      'the photo is still there',
    );
  });

  await step('approve a community request', page, async () => {
    await go(page, '/community-requests');
    await both(page, 'community-requests-waiting');
    await row(page, 'Sunday Sketchers').getByRole('link', { name: 'Open' }).click();
    await page.waitForURL(/community-requests\//);
    await both(page, 'community-request');
    await press(page, 'Approve and create');
    await page.locator('[aria-invalid="true"]').first().waitFor();
    await shot(page, 'community-request-wrong');
    const address = page.url();
    await page.getByLabel('What it is').fill('Drawing and writing');
    await page.getByLabel('Filter', { exact: true }).selectOption('Writing');
    await page.getByLabel('Area', { exact: true }).fill('Gulberg III');
    await page.getByRole('button', { name: 'Approve and create' }).dblclick();
    await page.waitForURL(/\/communities\/[0-9a-f-]{36}/);
    await row(page, 'Imran Javed').waitFor();
    check(count(`public.communities where name = 'Sunday Sketchers'`) === 1, 'not one community');
    check(
      count(`public.community_roles where user_id = '${WHO.imran}' and role = 'organiser'`) === 1,
      'Imran does not run it',
    );
    check(count(`public.notifications where user_id = '${WHO.imran}'`) > 0, 'Imran was not told');
    await go(page, address.replace(ADMIN, ''));
    await sees(page, 'This request is not waiting.');
    await shot(page, 'community-request-answered');
  });

  await step('decline a community request', page, async () => {
    await go(page, '/community-requests');
    await row(page, 'Loud Nights').getByRole('link', { name: 'Open' }).click();
    await page.waitForURL(/community-requests\//);
    await press(page, 'Decline');
    await sees(page, 'Choose one.');
    await page.getByLabel('Reason').fill('The link does not open. Send one that works.');
    await page.getByLabel('Can they send again?').selectOption('no');
    await press(page, 'Decline');
    await page.waitForURL(`${ADMIN}/community-requests`);
    await sees(page, 'Declined, cannot send again');
    const told = sql(
      `select title || '. ' || body from public.notifications where user_id = '${WHO.kiran}'`,
    );
    check(told.includes('The link does not open.'), `Kiran reads: ${told}`);
    await press(row(page, 'Loud Nights'), 'Let them send again');
    await gone(page.getByRole('button', { name: 'Let them send again' }));
    await both(page, 'community-requests-answered');
    check(count(`private.community_requests where broke_rules`) === 0, 'Kiran still cannot send');
  });

  await step('add a community, with mistakes first', page, async () => {
    await go(page, '/communities/new');
    await page.locator('main form button[type="submit"]').click();
    await page.locator('[aria-invalid="true"]').first().waitFor();
    await both(page, 'community-new-wrong');
    await page.getByLabel('Name', { exact: true }).fill('Quiet Chess');
    await page.getByLabel('Link name').fill('dog-ear-readers');
    await page.getByLabel('What it is').fill('Chess');
    await page.getByLabel('Filter', { exact: true }).selectOption('Games');
    await page.getByLabel('Area', { exact: true }).fill('Model Town');
    await page.getByLabel('How often it meets').fill('Every Monday');
    await page.locator('main form button[type="submit"]').click();
    await sees(page, 'Another community already uses this link name.');
    await page.getByLabel('Link name').fill('quiet-chess');
    await page.locator('main form button[type="submit"]').dblclick();
    await page.waitForURL(/\/communities\/[0-9a-f-]{36}/);
    await sees(page, 'Nobody runs this community, and it shows in the app.');
    check(count(`public.communities where slug = 'quiet-chess'`) === 1, 'not one community');
  });

  await step('cancel one event of a run', page, async () => {
    await go(page, '/events?find=reading+aloud');
    check((await row(page, 'Reading aloud').count()) === world.run.length, 'the run is not whole');
    await both(page, 'events');
    await go(page, `/events/${world.run[0]}`);
    await press(page, 'Cancel this event');
    await sees(page, 'Say why.');
    await both(page, 'event-of-a-run');
    await page.getByLabel('Reason').fill('The café asked for a quiet night.');
    await press(page, 'Cancel this event');
    await sees(page, 'Reason: The café asked for a quiet night.');
    check(page.lastQuestion.includes('1 person going or waiting is told.'), page.lastQuestion);
    await both(page, 'event-cancelled');
    check(
      count(`public.events where title = 'Reading aloud' and status = 'cancelled'`) === 1,
      'not one',
    );
    const told = (who) =>
      sql(`select coalesce(string_agg(title || '. ' || body, ' | '), '') from public.notifications
            where user_id = '${who}' and (title || body) like '%Reading aloud%'`);
    check(told(WHO.zara).includes('quiet night'), `the host reads: ${told(WHO.zara)}`);
    check(told(WHO.nida) !== '', 'the guest was not told');
    check(!told(WHO.nida).includes('quiet night'), `the guest reads the reason: ${told(WHO.nida)}`);
  });

  await step('cancel the rest of the run', page, async () => {
    await go(page, `/events/${world.run[1]}`);
    await page.getByLabel('This one and all that are left').check();
    await page.getByLabel('Reason').fill('The café closes for repairs.');
    await page.getByRole('button', { name: 'Cancel this event' }).dblclick();
    await sees(page, 'Reason: The café closes for repairs.');
    check(page.lastQuestion.includes(`all ${world.run.length - 1} events`), page.lastQuestion);
    check(
      count(`public.events where title = 'Reading aloud' and status <> 'cancelled'`) === 0,
      'some of the run is still on',
    );
  });

  await step('who came to an event, and who was marked by hand', page, async () => {
    const over = sql(`with e as (
        insert into public.events (community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, audience)
        values ('${READERS}', '${WALNUT}', 'Two chapters aloud', 'Bring a mug.', now() - interval '3 hours', now() - interval '1 hour', 8, 'confirmed', 'open')
        returning id)
      select id from e`);
    sql(`insert into public.event_attendance (event_id, user_id, how, set_by) values
      ('${over}', '${WHO.amna}', 'scan', '${WHO.zara}'), ('${over}', '${WHO.bilal}', 'scan', '${WHO.zara}'),
      ('${over}', '${WHO.kiran}', 'hand', '${WHO.zara}')`);
    await go(page, '/events?find=two+chapters');
    const listed = await row(page, 'Two chapters aloud').innerText();
    check(listed.includes('1 by hand'), `the list says: ${listed}`);
    await go(page, `/events/${over}`);
    await sees(
      page,
      '3 people came. 1 of them was marked by hand, the others had their ticket scanned.',
    );
    await sees(page, 'marked 1 person');
    await both(page, 'event-over');
    sql(`delete from public.event_attendance where event_id = '${over}'`);
    sql(`delete from public.events where id = '${over}'`);
  });

  await step('cancel an event that stands alone', page, async () => {
    const [alone] = JSON.parse(
      as(
        WHO.zara,
        `select public.post_event(gen_random_uuid(), '${READERS}', '${WALNUT}',
           'One quiet hour', ${inDays(3)}, ${inDays(3, 1)}, 6)`,
      ),
    ).event_ids;
    await go(page, `/events/${alone}`);
    await page.getByLabel('Reason').fill('Two events on one evening.');
    await press(page, 'Cancel this event');
    await sees(page, 'Reason: Two events on one evening.');
    check(page.lastQuestion.includes('Nobody is going or waiting'), page.lastQuestion);
    check(
      count(`public.events where id = '${alone}' and status = 'cancelled'`) === 1,
      'it is still on',
    );
  });
}

/** Last, because it cancels what is left of the events. */
export async function hideCommunity(page) {
  await step('hide a community and show it again', page, async () => {
    await go(page, `/communities/${READERS}`);
    const coming = count(
      `public.events where community_id = '${READERS}' and status = 'confirmed' and ends_at > now()`,
    );
    check(coming > 0, 'nothing is coming, so nothing is tried');
    await press(page, 'Hide community');
    await sees(page, 'Hidden from the app');
    check(page.lastQuestion.includes(`${coming}`), page.lastQuestion);
    await both(page, 'community-hidden');
    const sees_ = () =>
      as(WHO.nida, `select count(*) from public.communities where id = '${READERS}'`);
    check(sees_() === '0', 'people still see it');
    check(
      count(`public.events where id = '${SHORT_STORIES}' and status = 'cancelled'`) === 1,
      'its event is on',
    );
    await go(page, '/communities');
    check(
      (await row(page, 'Dog Ear Readers').innerText()).includes('Hidden'),
      'the list does not say so',
    );
    await go(page, `/communities/${READERS}`);
    await press(page, 'Show again');
    await page.getByRole('button', { name: 'Hide community' }).waitFor();
    check(sees_() === '1', 'people do not see it again');
    check(
      count(`public.events where id = '${SHORT_STORIES}' and status = 'cancelled'`) === 1,
      'the event came back',
    );
  });
}

/** What everybody was sent while the team worked, read for words that left Commotion. */
export async function notices(page) {
  await step('the words people were sent', page, async () => {
    const all = sql(`select distinct n.kind || ' | ' || n.title || ' | ' || coalesce(n.body, '')
                       from public.notifications n where n.kind not in ('challenge', 'season') order by 1`).split(
      '\n',
    );
    all.forEach((line) => console.log(`      ${line}`));
    const old = all.filter((line) => OLD_WORDS.test(line));
    check(old.length === 0, old.join(' / '));
  });
}
