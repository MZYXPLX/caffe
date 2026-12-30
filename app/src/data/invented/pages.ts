// The person pages of the boards (7.12 to 7.32). Everyone here is made up. Photos are marked
// placeholders: never stock or generated pictures of people.
import type { OpenPage, PhotoPile } from '../types/people';
import { MARGIN_NOTES } from './communities';

/** The list on 7.24. The Commotion team can change it. */
export const PAGE_PROMPTS: readonly { key: string; prompt: string }[] = [
  { key: 'usual_order', prompt: 'My usual order' },
  { key: 'talk_about', prompt: 'Talk to me about' },
  { key: 'sunday', prompt: 'On a Sunday you will find me' },
  { key: 'favourite_cafe', prompt: 'The café I keep going back to' },
  { key: 'reading', prompt: 'I am reading' },
  { key: 'ask_me', prompt: 'Ask me about' },
  { key: 'come_along', prompt: 'I will happily come along to' },
];

export const OMAR_PAGE = 'p:omar-farooq';
export const BILAL_PAGE = 'p:bilal-ahmed';
export const MAHAM_PAGE = 'p:maham-iqbal';
export const NOOR_PAGE = 'p:noor-aslam';
export const ZAIN_PAGE = 'p:zain-malik';
export const SANA_PAGE = 'p:sana-rafiq';
/** She blocked Ayesha, who was never told: nothing of hers shows. */
export const ZARA_PAGE = 'p:zara-sheikh';
/** Little added, and on 7.18 only for people in her hangouts. */
export const HIRA_PAGE = 'p:hira-javed';
/** Deleted their account (7.19). */
export const LEFT_PAGE = 'p:left';

type MetPerson = Pick<OpenPage, 'name' | 'scanned' | 'since' | 'coffee' | 'activities'> & {
  id: string;
  /** Whether they have a profile picture. */
  pictured: boolean;
  /** Their exact neighbourhood: a page says its group. */
  area: string;
  /** The communities that show their name, and how many events of each they went to. */
  communities: [id: string, events: number][];
  photos: Record<PhotoPile, number>;
  prompts: [key: string, answer: string][];
};

/** Somebody who starts hangouts and shows little on their page. */
const met = (
  id: string,
  name: string,
  area: string,
  since: string,
  prompts: MetPerson['prompts'],
): MetPerson => ({
  id,
  name,
  pictured: true,
  area,
  scanned: true,
  communities: [],
  since,
  coffee: { visits: 12, cafes: 4, newThisMonth: 1 },
  activities: { events: 1, eventsHosted: 0, hangouts: 3, hangoutsHosted: 2 },
  photos: { coffee: 1, activities: 0 },
  prompts,
});

export const MET_PEOPLE: readonly MetPerson[] = [
  {
    id: OMAR_PAGE,
    name: 'Omar Farooq',
    pictured: true,
    area: 'Gulberg III',
    scanned: true,
    communities: [
      [MARGIN_NOTES, 8],
      ['tuesday-boards', 6],
    ],
    since: '2026-06',
    coffee: { visits: 71, cafes: 11, newThisMonth: 4 },
    activities: { events: 14, eventsHosted: 6, hangouts: 9, hangoutsHosted: 7 },
    photos: { coffee: 3, activities: 3 },
    prompts: [
      ['talk_about', 'Old Lahore, cricket and bad films'],
      ['usual_order', 'Flat white, and whatever cake is left'],
      ['come_along', 'A long walk that ends at a café'],
    ],
  },
  {
    id: BILAL_PAGE,
    name: 'Bilal Ahmed',
    pictured: true,
    area: 'Model Town',
    scanned: true,
    communities: [['tuesday-boards', 5]],
    since: '2026-03',
    coffee: { visits: 22, cafes: 6, newThisMonth: 1 },
    activities: { events: 5, eventsHosted: 0, hangouts: 5, hangoutsHosted: 2 },
    photos: { coffee: 1, activities: 0 },
    prompts: [['ask_me', 'The best chai within a mile of here']],
  },
  {
    id: MAHAM_PAGE,
    name: 'Maham Iqbal',
    pictured: false,
    area: 'DHA Phase 5',
    scanned: true,
    communities: [],
    since: '2026-05',
    coffee: { visits: 9, cafes: 4, newThisMonth: 0 },
    activities: { events: 2, eventsHosted: 0, hangouts: 2, hangoutsHosted: 0 },
    photos: { coffee: 0, activities: 0 },
    prompts: [['sunday', 'Sketching somewhere with good light']],
  },
  {
    id: HIRA_PAGE,
    name: 'Hira Javed',
    pictured: true,
    area: 'Model Town',
    scanned: false,
    communities: [],
    since: '2026-07',
    coffee: { visits: 0, cafes: 0, newThisMonth: 0 },
    activities: { events: 0, eventsHosted: 0, hangouts: 1, hangoutsHosted: 0 },
    photos: { coffee: 0, activities: 1 },
    prompts: [],
  },
  met(NOOR_PAGE, 'Noor Aslam', 'Model Town', '2026-04', [
    ['usual_order', 'Cardamom tea, and somebody to talk to'],
  ]),
  met(ZAIN_PAGE, 'Zain Malik', 'DHA Phase 5', '2026-06', [['reading', 'Three books at once']]),
  met(SANA_PAGE, 'Sana Rafiq', 'Garden Town', '2026-08', [['talk_about', 'First drafts']]),
  met(ZARA_PAGE, 'Zara Sheikh', 'Gulberg III', '2026-05', []),
];

/** Ayesha's own page (7.22). `before`: her numbers from before the world began. */
export const AYESHA_PAGE = {
  photos: { coffee: 2, activities: 1 },
  prompts: [
    ['favourite_cafe', 'Grove Coffee, for the window seat'],
    ['reading', 'Whatever Margin Notes picked this month'],
  ] as [key: string, answer: string][],
  before: {
    coffee: { visits: 7, cafes: 1, newThisMonth: 1 },
    activities: { events: 4, eventsHosted: 0, hangouts: 3, hangoutsHosted: 1 },
    communities: { [MARGIN_NOTES]: 3 } as Record<string, number>,
  },
};
