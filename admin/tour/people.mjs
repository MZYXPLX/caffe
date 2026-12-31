// People: who is verified, what is reported about whom, flags, paid events and deleted accounts.
import {
  as,
  both,
  card,
  check,
  go,
  gone,
  loaded,
  open,
  press,
  row,
  sees,
  shot,
  sql,
  step,
  stored,
  withGoogle,
} from './lib.mjs';
import { READERS, makePayment, SHORT_STORIES, WHO } from './world.mjs';

const count = (query) => Number(sql(`select count(*) from ${query}`));
/** Opens one of the closed steps of a card and fills in its reason. */
async function reason(within, label, text, answers) {
  const part = within.locator('details', { hasText: label }).first();
  await part.locator('summary').click();
  await part.getByLabel('Reason').fill(text);
  if (answers) await part.getByLabel('Does this answer the reports?').selectOption(answers);
  await part.getByRole('button', { name: label, exact: true }).click();
}

async function videoPlays(page) {
  const player = page.locator('.verify-row video');
  await player.waitFor();
  await page.waitForFunction(
    () => {
      const video = document.querySelector('.verify-row video');
      return video && video.videoWidth > 0 && video.currentTime > 0.2;
    },
    null,
    { timeout: 15000 },
  );
}

export async function people(browser, page, world) {
  const reviewer = await open(browser);

  await step('a reviewer who is not on the team sees only verifications', reviewer, async () => {
    await withGoogle(reviewer, WHO.osama);
    await reviewer.waitForURL(/\/verification$/);
    await both(reviewer, 'verification-reviewer');
    const links = await reviewer
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link')
      .allInnerTexts();
    check(links.join() === 'Verification', `the menu has ${links.join(', ')}`);
    for (const path of ['/cafes', '/people-reports', '/team', '/deleted-accounts']) {
      await go(reviewer, path);
      check(reviewer.url().endsWith('/verification'), `${path} went to ${reviewer.url()}`);
    }
    await reviewer.getByRole('link', { name: 'Women', exact: true }).click();
    await reviewer.waitForURL(/show=women/);
    await row(reviewer, 'Amna Tariq').waitFor();
    check(!(await row(reviewer, 'Bilal Noor').count()), 'the filter lets Bilal through');
  });

  await step(
    'approve a verification, the picture and the video side by side',
    reviewer,
    async () => {
      // The member of the team has the same request open, and is too late.
      await go(page, `/verification/${world.amna.id}`);
      await row(reviewer, 'Amna Tariq').getByRole('link', { name: 'Amna Tariq' }).click();
      await reviewer.waitForURL(new RegExp(world.amna.id));
      await loaded(reviewer.locator('.verify-row'));
      await videoPlays(reviewer);
      await both(reviewer, 'verify-a-person');
      const [one, two] = await reviewer
        .locator('.verify-row figure')
        .evaluateAll((all) => all.map((figure) => figure.getBoundingClientRect().toJSON()));
      check(
        Math.abs(one.top - two.top) < 2 && two.left >= one.right,
        'they do not stand side by side',
      );
      await press(reviewer, 'Approve');
      await sees(reviewer, 'Choose yes or no.');
      await reviewer.getByLabel('Is this person a woman?').selectOption('yes');
      check(
        await stored('verification-videos', world.amna.video),
        'the video was gone before the answer',
      );
      await reviewer.getByRole('button', { name: 'Approve' }).dblclick();
      await reviewer.waitForURL(/\/verification$/);
      check(
        sql(
          `select state || ' ' || woman from private.verification_tries where id = '${world.amna.id}'`,
        ) === 'approved true',
        'Amna is not approved',
      );
      check(!(await stored('verification-videos', world.amna.video)), 'the video is still there');
      check(await stored('verification-pictures', world.amna.picture), 'the picture is gone');
      check(count(`public.notifications where user_id = '${WHO.amna}'`) > 0, 'Amna was not told');

      await page.getByLabel('Is this person a woman?').selectOption('no');
      await press(page, 'Approve');
      await sees(page, 'Somebody answered this request in the meantime.');
      await shot(page, 'verify-too-late');
    },
  );

  await step('decline a verification with a reason', page, async () => {
    await go(page, '/verification');
    await both(page, 'verification');
    await row(page, 'Bilal Noor').getByRole('link', { name: 'Bilal Noor' }).click();
    await page.waitForURL(new RegExp(world.bilal.id));
    await loaded(page.locator('.verify-row'));
    // As an iPhone sends it.
    await videoPlays(page);
    await press(page, 'Decline');
    await sees(page, 'Choose a reason.');
    await page.getByLabel('Reason').selectOption('other');
    await press(page, 'Decline');
    await sees(page, 'Write what the reason is.');
    await page.getByLabel('Reason').selectOption('turns');
    await page.getByLabel('Note').fill('Please look to your left as well.');
    await press(page, 'Decline');
    await page.waitForURL(/\/verification$/);
    await sees(page, 'Nobody is waiting.');
    check(!(await stored('verification-videos', world.bilal.video)), 'the video is still there');
    check(
      !(await stored('verification-pictures', world.bilal.picture)),
      'the picture is still there',
    );
    check(
      count(`storage.objects where bucket_id = 'verification-videos'`) === 0,
      'a video is left',
    );
    const mine = as(WHO.bilal, 'select public.my_verification()');
    check(mine.includes('look to your left'), `Bilal reads ${mine}`);
  });

  await step('an approval corrected, then taken back', page, async () => {
    await go(page, '/verification?find=amna');
    await sees(page, 'Amna Tariq, a woman');
    await page.locator('summary', { hasText: 'Change' }).click();
    await press(page, 'Take the approval back');
    await sees(page, 'Write why, for the rest of the team.');
    await both(page, 'verified-people-change');
    await page.getByLabel('Why').first().fill('Pressed the wrong answer.');
    await press(page, 'Correct to not a woman');
    await sees(page, 'Amna Tariq, not a woman');
    if (!(await page.getByRole('button', { name: 'Take the approval back' }).isVisible())) {
      await page.locator('summary', { hasText: 'Change' }).click();
    }
    await page.getByLabel('Why').nth(1).fill('It is somebody else on the picture.');
    await press(page, 'Take the approval back');
    await sees(page, 'Nobody found.');
    check(!(await stored('verification-pictures', world.amna.picture)), 'the picture stayed');
    check(count(`private.verification_deletions`) === 0, 'a file waits to be deleted');
  });
  await reviewer.context().close();

  await step('the reports about people', page, async () => {
    await go(page, '/people-reports');
    await loaded(page.locator('main'), 2);
    await both(page, 'people-reports-waiting');
  });

  await step('a hangout ended', page, async () => {
    const hangout = card(page, 'He sells tickets.');
    await hangout.locator('summary', { hasText: 'End hangout' }).click();
    await press(hangout, 'End hangout');
    await page.locator('[aria-invalid="true"]').first().waitFor();
    await hangout.getByLabel('Reason').fill('Hangouts are not for selling.');
    await press(hangout, 'End hangout');
    await gone(page.getByText('He sells tickets.'));
    check(
      count(`private.hangouts where id = '${world.hangout}' and cancelled_at is not null`) === 1,
      'the hangout is still on',
    );
    check(
      sql(
        `select string_agg(body, ' ') from public.notifications where user_id = '${WHO.danyal}'`,
      ).includes('Hangouts are not for selling.'),
      'Danyal does not read why',
    );
  });

  await step('a photo removed', page, async () => {
    const photo = card(page, 'Not their own photo');
    await loaded(photo);
    await reason(photo, 'Remove photo', 'This is a picture of somebody else.');
    await gone(page.getByText('Not their own photo').and(page.locator('main .report-list p')));
    check(
      count(`private.page_photos where id = '${world.photo}' and removed_by_team`) === 1,
      'the photo is still there',
    );
  });

  await step(
    'a person: an answer removed, then suspended, then the suspension lifted',
    page,
    async () => {
      const danyal = card(page, 'He wrote to me again and again.');
      await danyal.getByText('Feels unsafe').waitFor();
      await reason(danyal, 'Remove answer', 'Not about coffee.', 'no');
      await danyal.getByText('No photos and no answers.').waitFor();
      check(
        count(`private.people_reports where kind = 'person' and status = 'open'`) === 1,
        'the report closed',
      );
      await both(page, 'people-reports-later');
      await danyal.locator('summary', { hasText: 'Suspend person' }).click();
      await press(danyal, 'Suspend person');
      await page.locator('[aria-invalid="true"]').first().waitFor();
      await danyal.getByLabel('Reason').first().fill('He keeps writing to people who said no.');
      await press(danyal, 'Suspend person');
      await row(page, 'He keeps writing to people who said no.').waitFor();
      check(
        count(
          `private.people_suspensions where user_id = '${WHO.danyal}' and lifted_at is null`,
        ) === 1,
        'not suspended',
      );
      await both(page, 'people-suspended');
      await press(row(page, 'He keeps writing to people who said no.'), 'Lift suspension');
      await sees(page, 'Nobody is suspended.');
      check(
        count(
          `private.people_suspensions where user_id = '${WHO.danyal}' and lifted_at is null`,
        ) === 0,
        'still suspended',
      );
    },
  );

  await step('a message opened, its writer banned, the message removed', page, async () => {
    const message = card(page, 'Open the message');
    check(
      !(await message.innerText()).includes('not welcome'),
      'the message shows before it is opened',
    );
    await press(message, 'Open the message');
    await message.getByText('You are not welcome there').waitFor();
    await loaded(message);
    await both(page, 'people-message-opened');
    check(count('private.chat_report_openings') === 1, 'it was not written down who opened it');
    await reason(message, 'Ban person', 'Threatened somebody.', 'no');
    await row(page, 'Threatened somebody.').waitFor();
    check(
      sql(`select banned_until > now() from auth.users where id = '${WHO.faris}'`) === 't',
      'Faris can still sign in',
    );
    const again = card(page, 'Rude or hateful');
    await reason(again, 'Remove message', 'This is a threat.');
    await gone(page.getByRole('button', { name: 'Open the message' }));
    check(
      count(`private.chat_messages where id = '${world.message}' and removed_by_team`) === 1,
      'the message is still there',
    );
    await both(page, 'people-banned');
  });

  await step('reports about a community and an event', page, async () => {
    const community = card(page, 'Selling or spam');
    await community.getByLabel('Note').fill('Looked at it. They sell nothing.');
    await press(community, 'Dismiss');
    await gone(page.getByRole('heading', { name: 'Dog Ear Readers' }));
    const event = card(page, 'No books at all.');
    await event.getByLabel('Note').fill('Talked to the host.');
    await press(event, 'Mark as dealt with');
    await gone(page.getByRole('heading', { name: 'Short stories evening' }));
    await go(page, '/people-reports');
    await sees(page, 'No reports waiting.');
    await sees(page, 'Talked to the host.');
    check(
      count(`public.communities where id = '${READERS}' and hidden_at is null`) === 1,
      'it was hidden',
    );
    check(
      count(`public.events where id = '${SHORT_STORIES}' and status = 'confirmed'`) === 1,
      'the event is off',
    );
    await both(page, 'people-reports-answered');
  });

  await step('a review kept and a review removed', page, async () => {
    await go(page, '/reports');
    await both(page, 'review-reports-waiting');
    await press(card(page, 'Nobody ordered that.'), 'Dismiss, keep the review');
    await gone(page.getByText('Nobody ordered that.'));
    await press(card(page, 'Coffee was good but we waited'), 'Remove review');
    await sees(page, 'No reports waiting.');
    check(
      count(`public.reviews where id = 'b2000000-0000-4000-8000-000000000002'`) === 1,
      'the wrong one went',
    );
    check(
      as(
        WHO.nida,
        `select count(*) from public.reviews where id = 'b2000000-0000-4000-8000-000000000003'`,
      ) === '0',
      'the review is still there',
    );
    await both(page, 'review-reports-answered');
  });

  await step('a flag dismissed and one dealt with', page, async () => {
    await go(page, '/flags');
    await both(page, 'flags-waiting');
    const large = card(page, 'recorded 12 drinks');
    await large.getByLabel('Note').fill('A birthday, says the owner.');
    await press(large, 'Dismiss');
    await row(page, 'A birthday, says the owner.').waitFor();
    await press(card(page, 'on 5 days in one week'), 'Mark as dealt with');
    await row(page, 'on 5 days in one week').waitFor();
    check(
      sql(`select string_agg(kind || ' ' || status, ', ' order by kind) from public.flags
            where kind in ('large_order', 'same_customer')`) ===
        'large_order dismissed, same_customer actioned',
      'the flags are not answered',
    );
    await both(page, 'flags-answered');
  });

  await step('a deleted account put back', page, async () => {
    await go(page, '/deleted-accounts');
    await both(page, 'deleted-accounts');
    check((await row(page, 'Hiba Naeem').count()) === 1, 'Hiba is not in the list');
    await go(page, '/deleted-accounts?find=somebodyelse');
    await sees(page, 'Nobody found.');
    await go(page, '/deleted-accounts?find=hiba');
    await row(page, 'Hiba Naeem').getByRole('button', { name: 'Put back' }).dblclick();
    await page.waitForURL(/left=/);
    await sees(page, 'The account is back, and the person can sign in again.');
    await both(page, 'deleted-account-back');
    check(page.url().endsWith('left=0'), `something could not come back: ${page.url()}`);
    check(
      count(`public.users where id = '${WHO.hiba}' and display_name = 'Hiba Naeem'`) === 1,
      'Hiba is not back',
    );
    check(count(`auth.identities where user_id = '${WHO.hiba}'`) === 1, 'Hiba cannot sign in');
    check(
      count(`private.friends where '${WHO.hiba}' in (person_a, person_b)`) === 1,
      'the friend is gone',
    );
    check(
      count(`public.event_rsvps where user_id = '${WHO.hiba}' and status = 'going'`) === 1,
      'the place is gone',
    );
  });

  await step('let a host set a price', page, async () => {
    await go(page, '/paid-events');
    await both(page, 'paid-events');
    await go(page, '/paid-events?find=zara');
    await page.locator('summary', { hasText: 'Allow paid events' }).click();
    await press(page, 'Allow paid events');
    await page.locator('[aria-invalid="true"]').first().waitFor();
    await page.getByLabel('Why').fill('We know her, and she refunds.');
    await press(page, 'Allow paid events');
    await sees(page, 'Can set prices');
    check(as(WHO.zara, 'select public.may_set_prices()') === 't', 'Zara may not set a price');
    Object.assign(world, await makePayment(browser));
  });

  await step('a paid event and a reported payment', page, async () => {
    await go(page, '/events?find=paper');
    check(
      (await row(page, 'Paper making evening').innerText()).includes('Paid'),
      'the list does not say paid',
    );
    await go(page, `/events/${world.event}`);
    await sees(page, 'Paid, Rs 1,500');
    await both(page, 'event-paid');
    await go(page, '/people-reports');
    await page.getByRole('link', { name: 'Look at the payment' }).click();
    await page.waitForURL(new RegExp(world.payment));
    await loaded(page.locator('.photo-row'), 2);
    await sees(page, 'I paid on Monday evening.');
    await both(page, 'reported-payment');
    await press(page, 'Close the reports');
    await gone(page.getByRole('button', { name: 'Close the reports' }));
    check(
      count(`private.people_reports where kind = 'payment' and status = 'open'`) === 0,
      'still open',
    );
  });

  await step('somebody stopped from paid events let back', page, async () => {
    await go(page, '/paid-events');
    const stopped = card(page, 'Stopped from paid events');
    await stopped.getByText('Eman').first().waitFor();
    await both(page, 'paid-events-stopped');
    await stopped.locator('summary', { hasText: 'Lift the stop' }).click();
    await stopped.getByLabel('Why').fill('She showed us the transfer.');
    await press(stopped, 'Lift the stop');
    await sees(page, 'Nobody is stopped.');
    check(sql('select count(*) from private.paid_stop_lifts') === '1', 'the stop was not lifted');
  });

  await step('stop a host from setting prices', page, async () => {
    await go(page, '/paid-events?find=zara');
    await page.locator('summary', { hasText: 'Stop paid events' }).click();
    await page.getByLabel('Why').fill('Two people did not get their money back.');
    await press(page, 'Stop paid events');
    await page.locator('summary', { hasText: 'Allow paid events' }).waitFor();
    check(as(WHO.zara, 'select public.may_set_prices()') === 'f', 'Zara may still set a price');
  });
}
