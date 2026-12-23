// The person pages of the boards (7.12 to 7.32). Everyone here is made up. Photos are marked
// placeholders: never stock or generated pictures of people.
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
/** Little added, and on 7.18 only for people in her hangouts. */
export const HIRA_PAGE = 'p:hira-javed';
/** Deleted their account (7.19). */
export const LEFT_PAGE = 'p:left';

type MetPerson = {
  id: string;
  name: string;
  area: string;
  scanned: boolean;
  communities: string[];
  xp: number;
  rank: number | null;
  since: string;
  cafeVisits: number;
  hangouts: number;
  photos: number;
  prompts: [key: string, answer: string][];
};

export const MET_PEOPLE: readonly MetPerson[] = [
  {
    id: OMAR_PAGE,
    name: 'Omar Farooq',
    area: 'Gulberg',
    scanned: true,
    communities: [MARGIN_NOTES, 'tuesday-boards'],
    xp: 1240,
    rank: 31,
    since: '2026-06',
    cafeVisits: 14,
    hangouts: 3,
    photos: 6,
    prompts: [
      ['usual_order', 'Flat white, and whatever cake is left'],
      ['talk_about', 'Old Lahore, cricket and bad films'],
      ['come_along', 'A long walk that ends at a café'],
    ],
  },
  {
    id: BILAL_PAGE,
    name: 'Bilal Ahmed',
    area: 'Model Town',
    scanned: true,
    communities: ['tuesday-boards'],
    xp: 2010,
    rank: 6,
    since: '2026-03',
    cafeVisits: 22,
    hangouts: 5,
    photos: 1,
    prompts: [['ask_me', 'The best chai within a mile of here']],
  },
  {
    id: MAHAM_PAGE,
    name: 'Maham Iqbal',
    area: 'DHA Phase 5',
    scanned: true,
    communities: [],
    xp: 640,
    rank: 74,
    since: '2026-05',
    cafeVisits: 9,
    hangouts: 2,
    photos: 0,
    prompts: [['sunday', 'Sketching somewhere with good light']],
  },
  {
    id: HIRA_PAGE,
    name: 'Hira Javed',
    area: 'Model Town',
    scanned: false,
    communities: [],
    xp: 0,
    rank: null,
    since: '2026-07',
    cafeVisits: 0,
    hangouts: 1,
    photos: 1,
    prompts: [],
  },
];

/** Ayesha's own page (7.22). */
export const AYESHA_PAGE = {
  photos: 3,
  prompts: [
    ['favourite_cafe', 'Grove Coffee, for the window seat'],
    ['reading', 'Whatever Margin Notes picked this month'],
  ] as [key: string, answer: string][],
  before: { cafeVisits: 8, hangouts: 3 },
};

/** Omar asked to join Ayesha's hangout (7.15). */
export const OMAR_ASK = {
  id: 'ask-omar',
  note: 'I live nearby and would like a walk after work.',
};
