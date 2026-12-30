// Boards of page 12 (Communities and events), each labelled by its number on the sheet
// (design/BOARDS.md). The world starts on Tuesday at 5 pm with Ayesha a member of Margin Notes and
// going to its October read at Juniper tonight, 9 to 11 pm.
import {
  AYESHA,
  MARGIN_NOTES,
  MARGIN_NOTES_EVENT,
  TUESDAY_BOARDS_EVENT,
  WOMENS_READING_EVENT,
} from '../../invented';
import { daysBetween } from '../../../lib/dates';
import { playSignedOut, setLocation, setTimeOfDay } from '../actions';
import { simCommunities } from '../communitySource';
import { setConnection } from '../connection';
import { answerAsTeam } from '../rules/communityRequests';
import { loadWorld, updateWorld } from '../store';
import { worldNow } from '../counter';
import type { CommunitiesPart, SimCommunityEvent, SimRsvp } from '../types';
import { setMyVerification } from '../verificationSource';
import {
  board as anyBoard,
  fresh,
  minutes,
  none,
  SPOT,
  type BoardRoute,
  type BoardSection,
} from './kit';

/** Page 12's boards start at the normal start place, so walk times match the map (5.1). */
const board = (label: string, setup: () => Promise<unknown>, route: () => BoardRoute) =>
  anyBoard(
    label,
    async () => {
      await setLocation(SPOT);
      await setup();
    },
    route,
  );

const JUNIPER = 'juniper';
const ME = AYESHA.id;

/** Changes the communities part of the loaded world. */
async function change(edit: (part: CommunitiesPart) => Partial<CommunitiesPart>) {
  await loadWorld();
  updateWorld(({ communities }) => ({ communities: { ...communities, ...edit(communities) } }));
}

const mine = (r: SimRsvp, eventId: string) => r.eventId === eventId && r.userId === ME;

/** Ayesha is a member who has not answered tonight's read; her place goes to Kamran (12.4). */
const notGoingTonight = () =>
  change((p) => ({
    rsvps: p.rsvps.map((r) => (mine(r, MARGIN_NOTES_EVENT) ? { ...r, userId: 'p:kamran' } : r)),
  }));

/** Ayesha is not in Margin Notes, and Kamran has her place tonight, so it still has 14 going. */
const notInMarginNotes = () =>
  change((p) => ({
    memberships: p.memberships.filter((m) => !(m.userId === ME && m.communityId === MARGIN_NOTES)),
    rsvps: p.rsvps.map((r) => (mine(r, MARGIN_NOTES_EVENT) ? { ...r, userId: 'p:kamran' } : r)),
  }));

/** Ayesha has not said whether to show her name, so 12.14 asks. */
const noNameAnswer = () =>
  change((p) => {
    const nameAnswer = { ...p.nameAnswer };
    delete nameAnswer[ME];
    return { nameAnswer };
  });

const tab = (): BoardRoute => ({
  pathname: '/communities',
  params: { afresh: fresh() },
  tab: true,
});
let opened = '';
const community = (afresh = fresh()): BoardRoute => {
  opened = afresh;
  return { pathname: '/communities/[id]', params: { id: MARGIN_NOTES, afresh }, tab: true };
};
// The event page, settings and Report are drawn without the tab bar: they open over the tabs.
const event = (id = MARGIN_NOTES_EVENT, params: Record<string, string> = {}): BoardRoute => ({
  pathname: '/communities/event/[id]',
  params: { id, ...params, at: fresh() },
});
const settings = (params: Record<string, string> = {}): BoardRoute => ({
  pathname: '/communities/[id]/settings',
  params: { id: MARGIN_NOTES, ...params, at: fresh() },
});

/** Tonight's event is on: Ayesha at Juniper at 9:10 pm. */
async function onNow(near = true) {
  await setLocation(near ? { kind: 'cafe', cafeId: JUNIPER } : SPOT);
  await setTimeOfDay(minutes(21, 10));
}

/** Tonight's event is over: 11:30 pm. With `scanned`, Ayesha was scanned in at 9:20 too. */
async function over(scanned: boolean) {
  await setTimeOfDay(minutes(23, 30));
  // 14 others were scanned in, as board 12.13 has it (15 with Ayesha).
  await change((p) => ({
    events: p.events.map((e) =>
      e.id === MARGIN_NOTES_EVENT ? { ...e, others: { ...e.others, checkedIn: 14 } } : e,
    ),
  }));
  if (!scanned) return;
  await change((p) => {
    const event = p.events.find((e) => e.id === MARGIN_NOTES_EVENT)!;
    const at = new Date(new Date(event.startsAt).getTime() + 20 * 60_000).toISOString();
    return {
      attendance: [
        ...p.attendance,
        {
          eventId: MARGIN_NOTES_EVENT,
          userId: ME,
          visitId: 'v-board-12-13',
          walkIn: false,
          xp: 30,
          noXp: null,
          at,
        },
      ],
    };
  });
}

/** Ayesha is in no community and has no place at an event (12.2). */
const joinedNothing = () =>
  change((p) => ({
    memberships: p.memberships.filter((m) => m.userId !== ME),
    rsvps: p.rsvps.filter((r) => r.userId !== ME),
  }));

/** Events that their organisers called off: tonight's, or every one to come. */
const calledOff = (which: (event: SimCommunityEvent, now: Date) => boolean) =>
  change((p) => {
    const now = new Date(p.startedAt);
    return {
      events: p.events.map((e) =>
        new Date(e.startsAt) > now && which(e, now)
          ? {
              ...e,
              status: 'cancelled' as const,
              cancelledAt: now.toISOString(),
              cancelledBy: 'p:zara',
              cancelReason: 'The café has a private booking.',
            }
          : e,
      ),
    };
  });
const tonight = (event: SimCommunityEvent, now: Date) =>
  daysBetween(now, new Date(event.startsAt)) === 0;

/** What the boards of asking for a community have filled in. */
const CHESS = {
  name: 'Gulberg Chess Nights',
  kind: 'Games',
  about:
    'A friendly chess night for all levels. We bring boards and clocks, play a few rounds and teach anyone who wants to learn.',
  link: 'instagram.com/example',
  people: '10 to 30',
  often: 'Every week',
};
const form = (params: Record<string, string> = {}): BoardRoute => ({
  pathname: '/communities/submit',
  params: { ...CHESS, ...params, at: fresh() },
});
const request = (): BoardRoute => ({ pathname: '/communities/request', params: { at: fresh() } });
const sent = () => simCommunities.sendCommunityRequest(CHESS);

/** Ayesha sent it, and the Commotion team answered. Its push was seen then. */
async function answered(answer: Parameters<typeof answerAsTeam>[3]) {
  await sent();
  await loadWorld();
  updateWorld((world) => {
    const { part, inbox } = answerAsTeam(
      world.communities,
      world.inbox,
      ME,
      answer,
      worldNow(world),
    );
    return {
      communities: part,
      inbox: { ...inbox, pushes: inbox.pushes.map((p) => ({ ...p, bannered: true })) },
    };
  });
}
const declined = (brokeRules = false) =>
  answered({
    approve: false,
    brokeRules,
    reason: brokeRules
      ? 'The link shows a page that sells tickets, not a group that meets.'
      : 'We could not open the Instagram link, so we could not see the group. Add a link that works and send it again.',
  });

export const COMMUNITIES_SECTIONS: BoardSection[] = [
  {
    title: 'Communities',
    note: 'Tuesday at 5 pm. Ayesha is in Margin Notes, Night Shift Runners and Open Verse, and going to the October read at Juniper tonight.',
    boards: [
      board('12.1 Communities tab', none, tab),
      board('12.2 Communities tab: nothing joined', joinedNothing, tab),
      board('12.3 Community page', notInMarginNotes, () => community()),
      board(
        '12.3 Community page: not verified',
        async () => {
          await notInMarginNotes();
          await setMyVerification({});
        },
        () => community(),
      ),
      board('12.4 Community page: joined', notGoingTonight, () => community()),
      board(
        '12.5 Community page: from an invite',
        async () => {
          await notInMarginNotes();
          await change((p) => ({
            memberships: [
              ...p.memberships,
              {
                communityId: MARGIN_NOTES,
                userId: ME,
                kind: 'member',
                since: new Date(p.startedAt).toISOString(),
                alerts: { events: true, announcements: true },
              },
            ],
            welcome: { ...p.welcome, [ME]: [...(p.welcome[ME] ?? []), MARGIN_NOTES] },
          }));
        },
        // A page of it that is open already stays: closing it would take the welcome line with it.
        () => community(opened || fresh()),
      ),
      board(
        '12.8 Community page: following',
        async () => {
          await notInMarginNotes();
          await change((p) => ({
            memberships: [
              ...p.memberships,
              {
                communityId: MARGIN_NOTES,
                userId: ME,
                kind: 'follower',
                since: new Date(p.startedAt).toISOString(),
                alerts: { events: true, announcements: false },
              },
            ],
          }));
        },
        () => community(),
      ),
      board('12.9 Your settings for one community', none, () => settings()),
      board('12.10 Leave: are you sure', none, () => settings({ leave: '1' })),
      board('12.11 Report a community or event', none, () => ({
        pathname: '/communities/report',
        params: { kind: 'community', id: MARGIN_NOTES, at: fresh() },
      })),
    ],
  },
  {
    title: 'The Communities tab, its other states',
    note: 'The same Tuesday at 5 pm. For 12.28 set the text to its largest.',
    boards: [
      board('12.22 Communities tab: not verified', () => setMyVerification({}), tab),
      board(
        '12.22 Communities tab: not verified, nothing joined',
        async () => {
          await joinedNothing();
          await setMyVerification({});
        },
        tab,
      ),
      board(
        '12.22 Communities tab: our team is checking',
        () => setMyVerification({ state: 'waiting', saysWoman: true }),
        tab,
      ),
      board('12.22 Communities tab: signed out', playSignedOut, tab),
      board('12.23 Communities tab: nothing on tonight', () => calledOff(tonight), tab),
      board('12.23 Communities tab: no event planned', () => calledOff(() => true), tab),
      board('12.27 Communities tab at 360 px wide', none, tab),
      board('12.28 Communities tab at 360 px with the largest text', none, tab),
      board('12.1 Communities tab: location off', () => setLocation({ kind: 'off' }), tab),
      board('12.1 Communities tab: no internet, a saved copy', () => setConnection('offline'), tab),
      board(
        '12.1 Communities tab: no internet, nothing saved',
        () => setConnection('nothingSaved'),
        tab,
      ),
      board('12.1 Communities tab: loading', () => setConnection('slowFirst'), tab),
    ],
  },
  {
    title: 'Asking for a community',
    note: 'Ayesha organises nothing. Her request, and what the Commotion team answered. 12.15 and 12.16 are under Organiser.',
    boards: [
      board('12.17 Submit your community', none, () => form()),
      board('12.17 Submit your community: empty, or your draft', none, () => ({
        pathname: '/communities/submit',
        params: { at: fresh() },
      })),
      board('12.17 Submit your community: name taken', none, () =>
        form({ name: 'Margin Notes', refused: 'name_taken' }),
      ),
      board('12.17 Submit your community: wrong link', none, () =>
        form({ link: 'example.com/chess', refused: 'bad_link' }),
      ),
      board('12.17 Submit your community: no internet', none, () => form({ refused: 'not_saved' })),
      board('12.18 Community sent', sent, () => ({
        pathname: '/communities/submitted',
        params: { at: fresh() },
      })),
      board('12.19 Communities tab: request waiting', sent, tab),
      board(
        '12.19 Communities tab: request waiting, nothing joined',
        async () => {
          await joinedNothing();
          await sent();
        },
        tab,
      ),
      board('12.20 Your request', sent, request),
      board('12.21 Community not approved', () => declined(), request),
      board('12.21 Community not approved: it broke the rules', () => declined(true), request),
      board('13.13 Community page: just approved', () => answered({ approve: true }), tab),
    ],
  },
  {
    title: 'Events',
    note: 'The October read at Juniper, tonight 9 to 11 pm, and the button in each of its states.',
    boards: [
      board('12.6 Event page', notInMarginNotes, () => event()),
      board('12.7 Event button: you are going', none, () => event()),
      board(
        '12.7 Event button: join waitlist',
        () => change((p) => ({ rsvps: p.rsvps.filter((r) => !mine(r, TUESDAY_BOARDS_EVENT)) })),
        () => event(TUESDAY_BOARDS_EVENT),
      ),
      board('12.7 Event button: on the waitlist', none, () => event(TUESDAY_BOARDS_EVENT)),
      board('12.7 Event button: request to join', none, () => event(WOMENS_READING_EVENT)),
      board(
        '12.7 Event button: request sent',
        () =>
          change((p) => ({
            rsvps: [
              ...p.rsvps,
              {
                eventId: WOMENS_READING_EVENT,
                userId: ME,
                status: 'pending',
                joinedAt: new Date(p.startedAt).toISOString(),
                queuedAt: null,
                changedAt: new Date(p.startedAt).toISOString(),
              },
            ],
          })),
        () => event(WOMENS_READING_EVENT),
      ),
      board(
        '12.7 Event button: event cancelled',
        () =>
          change((p) => ({
            events: p.events.map((e) =>
              e.id === MARGIN_NOTES_EVENT
                ? {
                    ...e,
                    status: 'cancelled' as const,
                    cancelledAt: new Date(p.startedAt).toISOString(),
                    cancelledBy: 'p:zara',
                    cancelReason: 'Juniper is closed for a private booking.',
                  }
                : e,
            ),
          })),
        () => event(),
      ),
      board(
        '12.12 Event page: on now',
        () => onNow(),
        () => event(),
      ),
      board(
        '12.12 Event page: on now, away from the café',
        () => onNow(false),
        () => event(),
      ),
      board(
        '12.12 Event page: on now, walk in',
        async () => {
          await notInMarginNotes();
          await onNow();
        },
        () => event(),
      ),
      board(
        '12.13 Event page: over',
        () => over(true),
        () => event(),
      ),
      board(
        '12.13 Event page: over, not scanned',
        () => over(false),
        () => event(),
      ),
      board('12.14 Show your name?', noNameAnswer, () =>
        event(MARGIN_NOTES_EVENT, { ask: 'going' }),
      ),
    ],
  },
];
