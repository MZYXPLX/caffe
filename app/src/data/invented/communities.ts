// The invented communities and their events (pages 12, 13 and 17, the community board 11.2, and
// the Events filter on the map, 5.6 to 5.8). Every community, person and event here is made up.
// Days count from the world's today (0 is today); times are minutes after midnight.
import { monthName } from '../../lib/dates';
import { lahore, lahoreMidnight } from '../../lib/lahore';
import type { MapEvent } from '../types';
import { groveCoffee, juniper, lantern, oakline } from './cafes';
import { at } from './places';

export type CommunityPlan = {
  id: string;
  name: string;
  kind: string;
  tag: 'Books' | 'Running' | 'Games' | 'Writing' | 'Poetry' | 'Drawing';
  area: string;
  often: string;
  about: string;
  whatsapp: string | null;
  photos: number;
  initials: string;
  cafeIds: string[];
  /** Organiser first, then co-hosts. Ids of invented people (`p:…`) or accounts. */
  organisers: string[];
  /** Members and followers who are not accounts in the world. */
  others: { members: number; followers: number };
  pastEventsBefore: number;
  /** The guests of this month's events before the world began, as 12.24 draws them. */
  month: { guests: number; events: number } | null;
};

/** Invented people who RSVP, run communities or wait for approval. */
export const COMMUNITY_PEOPLE: Record<string, string> = {
  'p:zara': 'Zara Iqbal',
  'p:omar': 'Omar Siddiqui',
  'p:fatima': 'Fatima Malik',
  'p:saad': 'Saad Chaudhry',
  'p:zainab': 'Zainab Qureshi',
  'p:kamran': 'Kamran Ali',
  'p:mehreen': 'Mehreen Butt',
  'p:ali': 'Ali Raza',
  'p:noor': 'Noor Fatima',
  'p:danish': 'Danish Akhtar',
  'p:sadia': 'Sadia Anwar',
  'p:haris': 'Haris Javed',
  'p:mahnoor': 'Mahnoor Khan',
};

const GUEST_WOMEN = ['Sara', 'Hafsa', 'Maryam', 'Nimra', 'Iqra', 'Sana', 'Anum'];
const GUEST_MEN = ['Bilal', 'Omer', 'Junaid', 'Taha', 'Asad', 'Fahad', 'Hamza'];
const GUEST_LAST = ['Khan', 'Bhatti', 'Rizvi', 'Ahmed', 'Sheikh', 'Mir', 'Tariq', 'Lodhi', 'Dar'];

/** Everybody else at an event has a name too, for the hosts at the door (11.8): 63 without two alike. */
export function guestName(n: number, audience: 'women' | 'open' = 'open'): string {
  const first = audience === 'open' && n % 2 === 1 ? GUEST_MEN : GUEST_WOMEN;
  return `${first[n % first.length]} ${GUEST_LAST[n % GUEST_LAST.length]}`;
}

/** Events of Margin Notes the invented people came to before the world began (13.10). */
export const PAST_ATTENDANCE: Record<string, number> = { 'p:fatima': 3, 'p:zainab': 1 };

const plan = (p: CommunityPlan) => p;

export const MARGIN_NOTES = 'margin-notes';

export const COMMUNITY_PLANS: CommunityPlan[] = [
  // In the order Discover lists them (12.2).
  plan({
    id: 'second-draft',
    name: 'Second Draft',
    kind: 'Writing',
    tag: 'Writing',
    area: 'Gulberg',
    often: 'Every other Sunday',
    about: 'Two hours of quiet writing, then ten minutes to share a page if you want to.',
    whatsapp: null,
    photos: 0,
    initials: 'SD',
    cafeIds: [lantern.id],
    organisers: ['p:noor'],
    others: { members: 26, followers: 12 },
    pastEventsBefore: 6,
    month: { guests: 38, events: 3 },
  }),
  plan({
    id: 'open-verse',
    name: 'Open Verse',
    kind: 'Poetry',
    tag: 'Poetry',
    area: 'Gulberg',
    often: 'First Friday of the month',
    about: 'An open mic for poems in English, Urdu and Punjabi. Read your own or one you love.',
    whatsapp: null,
    photos: 0,
    initials: 'OV',
    cafeIds: [groveCoffee.id, lantern.id],
    organisers: ['p:mehreen'],
    others: { members: 48, followers: 22 },
    pastEventsBefore: 9,
    month: { guests: 94, events: 5 },
  }),
  plan({
    id: 'tuesday-boards',
    name: 'Tuesday Boards',
    kind: 'Board games',
    tag: 'Games',
    area: 'Gulberg',
    often: 'Every Tuesday',
    about: 'Board games every week at Nightjar. Bring one or play ours. Beginners welcome.',
    whatsapp: null,
    photos: 1,
    initials: 'TB',
    cafeIds: ['nightjar'],
    organisers: ['p:kamran'],
    others: { members: 64, followers: 30 },
    pastEventsBefore: 40,
    month: { guests: 168, events: 8 },
  }),
  plan({
    id: MARGIN_NOTES,
    name: 'Margin Notes',
    kind: 'Book circle',
    tag: 'Books',
    area: 'Gulberg',
    often: 'Last Thursday of the month',
    about:
      'We read one book a month and meet on the last Thursday at Juniper to talk it through. Finished, half-read or just curious, you are welcome. Spare copies go round the group.',
    whatsapp: 'https://chat.whatsapp.com/InventedMargin01',
    photos: 3,
    initials: 'MN',
    cafeIds: [juniper.id, groveCoffee.id],
    organisers: ['p:zara', 'p:omar'],
    // 86 members with Ayesha; 41 followers with alerts on.
    others: { members: 85, followers: 41 },
    pastEventsBefore: 11,
    month: { guests: 61, events: 4 },
  }),
  plan({
    id: 'night-shift-runners',
    name: 'Night Shift Runners',
    kind: 'Run crew',
    tag: 'Running',
    area: 'Gulberg',
    often: 'Every Saturday, 6 am',
    about:
      'A 5 km loop round the Gulberg blocks at an easy pace, then coffee at Oakline. Nobody is left behind.',
    whatsapp: 'https://chat.whatsapp.com/InventedRunners01',
    photos: 2,
    initials: 'NS',
    cafeIds: [oakline.id, groveCoffee.id],
    organisers: ['p:danish'],
    others: { members: 140, followers: 52 },
    pastEventsBefore: 30,
    month: { guests: 212, events: 9 },
  }),
  plan({
    id: 'night-sketch',
    name: 'Night Sketch',
    kind: 'Drawing',
    tag: 'Drawing',
    area: 'Gulberg',
    often: 'Now and then',
    about: 'Bring a sketchbook and draw the room. No teaching, no critique.',
    whatsapp: null,
    photos: 0,
    initials: 'NS',
    cafeIds: [groveCoffee.id],
    organisers: ['p:sadia'],
    others: { members: 14, followers: 9 },
    pastEventsBefore: 2,
    month: null,
  }),
];

/** The communities the returning customer belongs to (12.1, 11.2). */
export const AYESHA_COMMUNITIES = [MARGIN_NOTES, 'night-shift-runners', 'open-verse'];

/** An event as a board draws it. */
export type EventPlan = {
  id: string;
  cafeId: string;
  community: MapEvent['community'];
  /** The event's name; Margin Notes names its read after the month it is in. */
  title: string | ((start: Date) => string);
  /**
   * Days from the start of the world; or the first given weekday (0 Sunday) from day `from` on,
   * up to `upTo` if given, else `otherwise`; with `firstOfMonth`, only a date in a month's first week.
   */
  day:
    | number
    | { weekday: number; from: number; upTo?: number; otherwise?: number; firstOfMonth?: boolean };
  starts: number;
  ends: number;
  /** Invented people going who are not accounts. */
  going: number;
  capacity: number;
  description?: string;
  status?: 'requested' | 'confirmed' | 'declined' | 'cancelled';
  audience?: 'open' | 'women';
  /** On for an event for women, unless it says otherwise. */
  approval?: boolean;
  /** Off for an event for women, unless it says otherwise. */
  walkIns?: boolean;
  perk?: 'none' | 'double_punch';
  /** The events of one repeating run share it. */
  run?: { id: string; repeat: 'weekly' | 'monthly' };
  /** Scanned in before the world began: past events (12.13, "22 attended"). */
  attended?: number;
  note?: string;
};

/** The day of a plan, counted from the start of the world. */
export function planDay(day: EventPlan['day'], start: Date): number {
  if (typeof day === 'number') return day;
  for (let d = day.from; d <= (day.upTo ?? day.from + 62); d++) {
    const at = lahore(lahoreMidnight(start, d));
    if (at.day !== day.weekday) continue;
    if (day.firstOfMonth && at.date > 7) continue;
    return d;
  }
  return day.otherwise ?? day.from;
}

const ref = (id: string): MapEvent['community'] => {
  const c = COMMUNITY_PLANS.find((p) => p.id === id)!;
  return { id: c.id, name: c.name, kind: c.kind };
};

const monthlyRead = (start: Date) => `${monthName(start)} read, open discussion`;

const READ_ABOUT = (start: Date) =>
  `We are talking about ${monthName(start)}'s book, start to finish. No need to have read all of it, and no need to speak if you would rather listen. Juniper keeps the upstairs tables free for us from 9.`;

const NOTE =
  'Corner tables upstairs if possible. Most people order one drink, some stay for a second.';

/** The event Home shows the returning customer going to: Margin Notes tonight at Juniper. */
export const MARGIN_NOTES_EVENT = 'margin-notes';
/** Tuesday Boards later in the week: full, the customer second on the waitlist. */
export const TUESDAY_BOARDS_EVENT = 'tuesday-boards';
/** Margin Notes' approval event, with three people waiting (13.10). */
export const WOMENS_READING_EVENT = 'womens-reading';
/** Margin Notes' request Juniper has not answered (13.6, 14.3, 17.1). */
export const BOOK_SWAP_EVENT = 'book-swap';

// Events at Fernhouse, which has no punch card: nobody was asked, so each was live as it was posted.
const FERNHOUSE = 'fernhouse';
/** Tonight at Fernhouse. Its title has the café's name in it: somebody not verified never reads it. */
export const NIGHT_SKETCH_EVENT = 'night-sketch-tonight';
/** Margin Notes' own at Fernhouse: "Posted" in its hosts' list (13.6). */
export const GARDEN_EVENT = 'garden-hour';
/** For women, at Fernhouse. */
export const WOMENS_DRAWING_EVENT = 'womens-drawing';

/** Margin Notes tonight: 14 of 20 going with the customer, double punch at Juniper. */
const marginNotesTonight: EventPlan = {
  id: MARGIN_NOTES_EVENT,
  cafeId: juniper.id,
  community: ref(MARGIN_NOTES),
  title: monthlyRead,
  day: 0,
  starts: at(21),
  ends: at(23),
  // With Ayesha, Fatima, Saad, Haris and Mahnoor: 14. Zara and Omar run it, so they take no place.
  going: 9,
  capacity: 20,
  perk: 'double_punch',
  note: NOTE,
};

const tuesdayBoards: EventPlan = {
  id: TUESDAY_BOARDS_EVENT,
  cafeId: 'nightjar',
  community: ref('tuesday-boards'),
  title: 'Board games night',
  // The next Tuesday when it is 1 to 6 days away. When the world starts on a Tuesday that is a
  // week off, past the map's Events board (5.6), which draws it later this week: then day 3, and
  // it shows another weekday (accepted by the PM, 17 Dec).
  day: { weekday: 2, from: 1, upTo: 6, otherwise: 3 },
  starts: at(20),
  ends: at(22),
  going: 16,
  capacity: 16,
  description: 'Twelve tables of games. Kamran teaches anything new at the start.',
};

/** Every community's events at the start of the world, past and to come. */
export const WORLD_EVENTS: EventPlan[] = [
  marginNotesTonight,
  tuesdayBoards,
  {
    id: 'runners-saturday',
    cafeId: oakline.id,
    community: ref('night-shift-runners'),
    title: 'Saturday 5 km',
    // The first Saturday after this week, so the map's Events board (5.6) keeps its two cafés.
    day: { weekday: 6, from: 7 },
    starts: at(6),
    ends: at(7, 30),
    going: 31,
    capacity: 40,
    description: 'Meet at Oakline at 6. Coffee after.',
  },
  {
    id: 'second-draft-sunday',
    cafeId: lantern.id,
    community: ref('second-draft'),
    title: 'Writing hour',
    day: { weekday: 0, from: 7 },
    starts: at(16),
    ends: at(18),
    going: 5,
    capacity: 12,
  },
  {
    id: 'open-verse-friday',
    cafeId: lantern.id,
    community: ref('open-verse'),
    title: 'Open mic',
    // "First Friday of the month" (12.1): the first one at least two weeks away.
    day: { weekday: 5, from: 14, firstOfMonth: true },
    starts: at(19),
    ends: at(21),
    going: 11,
    capacity: 30,
  },
  {
    id: WOMENS_READING_EVENT,
    cafeId: lantern.id,
    community: ref(MARGIN_NOTES),
    title: "Women's reading evening",
    day: 11,
    starts: at(18),
    ends: at(20),
    going: 14,
    capacity: 20,
    audience: 'women',
    description: 'A reading evening for women. Bring a book you love and a page to read aloud.',
  },
  {
    id: BOOK_SWAP_EVENT,
    cafeId: juniper.id,
    community: ref(MARGIN_NOTES),
    title: 'Book swap evening',
    day: 9,
    starts: at(17),
    ends: at(19),
    going: 0,
    capacity: 20,
    status: 'requested',
    description: 'Bring a book you have finished and leave with one you have not.',
    note: NOTE,
  },
  {
    id: 'late-reading',
    cafeId: 'nightjar',
    community: ref(MARGIN_NOTES),
    title: 'Late reading night',
    day: 2,
    starts: at(22),
    ends: at(24),
    going: 0,
    capacity: 20,
    status: 'declined',
  },
  {
    id: NIGHT_SKETCH_EVENT,
    cafeId: FERNHOUSE,
    community: ref('night-sketch'),
    title: 'Drawing the garden at Fernhouse',
    // After Margin Notes, so that one stays the next to start tonight.
    day: 0,
    starts: at(21, 30),
    ends: at(23),
    going: 6,
    capacity: 15,
    description:
      'Bring a sketchbook. We draw the garden by its lamps, and nobody has to show a page.',
  },
  {
    id: WOMENS_DRAWING_EVENT,
    cafeId: FERNHOUSE,
    community: ref('night-sketch'),
    title: "Women's drawing evening",
    day: 5,
    starts: at(17),
    ends: at(19),
    going: 7,
    capacity: 14,
    audience: 'women',
    approval: false,
    description: 'An evening of drawing for women. Paper and pencils are there.',
  },
  {
    id: GARDEN_EVENT,
    cafeId: FERNHOUSE,
    community: ref(MARGIN_NOTES),
    title: 'An hour in the garden',
    day: 10,
    starts: at(16),
    ends: at(18),
    going: 3,
    capacity: 12,
    description:
      "Bring whatever you're reading. One quiet hour under the trees, then we talk about it.",
  },
  ...[1, 2, 3, 4].map((n): EventPlan => ({
    id: `garden-writing-${n}`,
    cafeId: FERNHOUSE,
    community: ref('second-draft'),
    title: 'Pages by hand',
    day: 6 + (n - 1) * 7,
    starts: at(13),
    ends: at(14, 30),
    going: n === 1 ? 4 : 0,
    capacity: 12,
    run: { id: 'garden-writing', repeat: 'weekly' },
    description: 'An hour of writing by hand, then tea.',
  })),
  // Past events: how many came, never who.
  {
    id: 'margin-notes-past-1',
    cafeId: juniper.id,
    community: ref(MARGIN_NOTES),
    title: monthlyRead,
    day: -21,
    starts: at(20),
    ends: at(22),
    going: 22,
    capacity: 25,
    attended: 22,
    perk: 'double_punch',
  },
  {
    id: 'margin-notes-past-2',
    cafeId: groveCoffee.id,
    community: ref(MARGIN_NOTES),
    title: monthlyRead,
    day: -49,
    starts: at(16),
    ends: at(17, 45),
    going: 18,
    capacity: 20,
    attended: 18,
  },
  {
    id: 'margin-notes-past-3',
    cafeId: juniper.id,
    community: ref(MARGIN_NOTES),
    title: monthlyRead,
    day: -77,
    starts: at(20),
    ends: at(22),
    going: 19,
    capacity: 20,
    attended: 19,
  },
];

/** Descriptions for events that take theirs from the month. */
export const describe = (event: EventPlan, start: Date): string =>
  event.description ?? (event.title === monthlyRead ? READ_ABOUT(start) : '');

/** The week's events as each Events board of the map draws them (5.6 to 5.8). */
export const EVENT_PLANS = {
  /** 5.6: Margin Notes tonight at Juniper, and a game night later in the week. */
  week: [marginNotesTonight, tuesdayBoards],
  /** 5.7: three events at Grove tonight, and Margin Notes on Saturday. */
  groveTonight: [
    {
      id: 'open-verse',
      cafeId: groveCoffee.id,
      community: ref('open-verse'),
      title: 'Open mic',
      day: 0,
      starts: at(19),
      ends: at(21),
      going: 11,
      capacity: 30,
    },
    {
      id: 'second-draft',
      cafeId: groveCoffee.id,
      community: ref('second-draft'),
      title: 'Writing hour',
      day: 0,
      starts: at(20),
      ends: at(22),
      going: 9,
      capacity: 12,
    },
    {
      id: 'night-sketch',
      cafeId: groveCoffee.id,
      community: ref('night-sketch'),
      title: 'Sketch night',
      day: 0,
      starts: at(21),
      ends: at(22, 30),
      going: 6,
      capacity: 15,
    },
    { ...marginNotesTonight, id: 'margin-notes-sat', day: 4, going: 8 },
  ],
  /** 5.8: nothing this week. */
  none: [],
} satisfies Record<string, EventPlan[]>;

export type EventSet = keyof typeof EVENT_PLANS;
