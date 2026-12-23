// The pages part at the start of the world: Ayesha's page as 7.22 draws it, and the people of the
// boards whose pages she can open.
import {
  AYESHA,
  AYESHA_PAGE,
  LEFT_PAGE,
  MET_PEOPLE,
  OMAR_ASK,
  OMAR_PAGE,
} from '../../invented';
import type { PagesPart, SimPage } from '../types';

const pageOf = (id: string, photos: number, prompts: [string, string][]): SimPage => ({
  audience: 'everyone',
  photos: Array.from({ length: photos }, (_, i) => ({ id: `${id}-photo-${i + 1}` })),
  prompts: prompts.map(([key, answer]) => ({ key, answer })),
});

export const EMPTY_PAGES: PagesPart = {
  pages: {},
  met: {},
  left: [],
  before: {},
  hidden: {},
  blocks: [],
  reports: [],
  terms: {},
  photoAsked: [],
  asks: [],
  seq: 0,
};

export const seedPages = (): PagesPart => ({
  ...EMPTY_PAGES,
  pages: {
    [AYESHA.id]: pageOf(AYESHA.id, AYESHA_PAGE.photos, AYESHA_PAGE.prompts),
    ...Object.fromEntries(MET_PEOPLE.map((p) => [p.id, pageOf(p.id, p.photos, p.prompts)])),
  },
  met: Object.fromEntries(
    MET_PEOPLE.map(({ id, photos: _photos, prompts: _prompts, xp, rank, ...facts }) => [
      id,
      { ...facts, season: { xp, rank }, together: false },
    ]),
  ),
  left: [LEFT_PAGE],
  before: { [AYESHA.id]: AYESHA_PAGE.before },
  asks: [
    {
      ...OMAR_ASK,
      personId: OMAR_PAGE,
      firstName: 'Omar',
      full: false,
      withdrawn: false,
      answer: null,
    },
  ],
});
