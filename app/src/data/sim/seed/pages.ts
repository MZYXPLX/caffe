// The pages part at the start of the world: Ayesha's page as 7.22 draws it, and the people of the
// boards whose pages she can open.
import { AYESHA, AYESHA_PAGE, LEFT_PAGE, MET_PEOPLE, ZARA_PAGE } from '../../invented';
import type { PhotoPile } from '../../types/people';
import type { PagesPart, SimPage } from '../types';

/** The coffee photos are photo-1 and on, then those of the activities. */
const pageOf = (
  id: string,
  { coffee, activities }: Record<PhotoPile, number>,
  prompts: [string, string][],
): SimPage => ({
  audience: 'everyone',
  photos: Array.from({ length: coffee + activities }, (_, i) => ({
    id: `${id}-photo-${i + 1}`,
    pile: i < coffee ? 'coffee' : 'activities',
  })),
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
  seq: 0,
};

export const seedPages = (): PagesPart => ({
  ...EMPTY_PAGES,
  pages: {
    [AYESHA.id]: pageOf(AYESHA.id, AYESHA_PAGE.photos, AYESHA_PAGE.prompts),
    ...Object.fromEntries(MET_PEOPLE.map((p) => [p.id, pageOf(p.id, p.photos, p.prompts)])),
  },
  met: Object.fromEntries(
    MET_PEOPLE.map(({ id, photos: _photos, prompts: _prompts, ...facts }) => [id, facts]),
  ),
  left: [LEFT_PAGE],
  // The other way round: Ayesha has nobody in "People you blocked", and sees nothing of Zara's.
  blocks: [{ by: ZARA_PAGE, id: AYESHA.id }],
  before: { [AYESHA.id]: AYESHA_PAGE.before },
});
