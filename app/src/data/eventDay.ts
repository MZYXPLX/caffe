// An event as a person may know it who may not know where it is: the day and the city or the
// neighbourhood, never a time or a café (docs/contracts/events-access.md). The server's answers, the
// simulated world and the phone's copies all make it the same way here.
import type { Cafe } from './types';

const DAY_MS = 24 * 3_600_000;
/** Lahore is UTC+5 all year. */
const LAHORE_MS = 5 * 3_600_000;

const midnight = (at: number) => lahoreDay(at) * DAY_MS - LAHORE_MS;

/** The start of the day in Lahore: a day without its time. */
export const dayOf = (at: string): string => new Date(midnight(Date.parse(at))).toISOString();

export const endOfDay = (at: string): string =>
  new Date(midnight(Date.parse(at)) + DAY_MS - 1000).toISOString();

/** The number of a day in Lahore, to count days and to compare them. */
export const lahoreDay = (at: number): number => Math.floor((at + LAHORE_MS) / DAY_MS);

/**
 * What an event is called where its own title would give its café away: always the community's name, which
 * everybody reads beside it anyway. The café's names change nothing; the phone's copies still hand them over.
 */
export const eventBy = (
  community: string,
  _names?: readonly (string | null | undefined)[],
): string => `An event by ${community}`;

/** What stands where the café would: only the neighbourhood, or the city. */
export const dayOnlyCafe = (area: string): Cafe => ({
  id: '',
  name: area,
  shortName: area,
  area,
  city: '',
});

const CLOCK = String.raw`([01]?\d|2[0-3])`;
const BEFORE = 'at|from|by|until|till|around|after|before|doors|starts?|starting|begins?';
const NUMBERS = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve';
/** The ways a text says a time, as private.says_time has them on the server. */
const TIMES = [
  String.raw`(^|[^0-9a-z])${CLOCK}([:.][0-5]\d)? ?(am|pm|a\.m|p\.m|o.?clock|ish|baje|bajay|h)([^a-z]|$)`,
  String.raw`(^|[^0-9:.])${CLOCK}:[0-5]\d(\D|$)`,
  String.raw`(^|\D)([01]\d|2[0-3])[0-5]\d ?(h|hrs|hours)([^a-z]|$)`,
  String.raw`(^|[^a-z])(${BEFORE}|@) ?${CLOCK}([:.][0-5]\d)?([^0-9a-z]|$)`,
  String.raw`\b(${BEFORE}) (half past |quarter (past|to) )?(${NUMBERS})\b`,
  String.raw`\b(${NUMBERS}) (fifteen|thirty|forty.?five)\b`,
  String.raw`\b(noon|midday|midnight)\b`,
  'بجے',
].map((times) => new RegExp(times));
/** "7 to 9", and not "chapters 7 to 9". */
const FROM_TO = new RegExp(String.raw`(^|[^0-9a-z])${CLOCK} ?(-|–|to) ?${CLOCK}([^0-9a-z]|$)`);
const OF_A_BOOK =
  /\b(chapters?|pages?|parts?|verses?|volumes?|levels?|rounds?|ages?|aged) \d+ ?(-|–|to) ?\d+/g;

/** Whether a text says at what time something is. */
export const saysTime = (text: string): boolean => {
  const plainly = text.normalize('NFKC').toLowerCase();
  return TIMES.some((times) => times.test(plainly)) || FROM_TO.test(plainly.replace(OF_A_BOOK, ''));
};

/** Letters and digits only, so "Grove Coffee's" is still Grove Coffee, and "Zoé" is "Zoe". */
const plain = (text: string) =>
  ` ${text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['\u2019]s\b/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;

/** Words that many cafés and many events have, so none of them says which café it is. The server has the same. */
export const ORDINARY_WORDS: ReadonlySet<string> = new Set(
  `
  a an the and or of in on at by to for from with as so if up do go be am is are it its we us our
  you your he his she her they their me my i no not all any this that oh ok hi vs one two three
  four five six seven eight nine ten twelve hundred first second third last next half double
  single new old young big small little tiny great good best better fine fresh happy lucky lovely
  sweet hot cold cool warm wild quiet slow fast high low long short open free real true full
  simple red blue green black white yellow orange pink purple brown grey gray gold golden silver
  day days night nights morning mornings evening evenings afternoon noon midnight today tonight
  week weekend month year hour hours time dawn dusk sunrise sunset sun moon star stars sky rain
  monday tuesday wednesday thursday friday saturday sunday january february march april may june
  july august september october november december spring summer autumn winter season monsoon cafe
  cafes caffe coffee coffees tea teas chai matcha espresso latte mocha brew brews bean beans roast
  roasts roaster roasters roastery cup cups mug mugs pot kettle milk sugar honey bread toast cake
  cakes pie cookie cookies bake bakes baker bakers bakery kitchen food foods eat eats eatery diner
  dine dining restaurant bistro grill burger burgers pizza pasta breakfast brunch lunch dinner
  dessert desserts juice bar pub lounge deli canteen house houses home room rooms place space spot
  corner nook garden gardens yard courtyard court patio terrace terraces roof rooftop balcony park
  gate door doors window table tables shop shops store stores stall studio hall hub club hut cabin
  cottage villa floor upstairs downstairs station stop point city town village country world
  street road lane avenue square plaza market mall book books bookshop library read reads reader
  readers reading story stories poem poems poetry poet poets word words page pages chapter letter
  letters pen paper art arts artist artists craft crafts music song songs film films cinema movie
  movies photo photos game games board play player players chess quiz run runs runner runners walk
  walks walker ride hike yoga dance talk talks friend friends people family women men girls boys
  kids meet meeting meetup social community society circle group crew class workshop event events
  party fun life love peace co company brothers sons lahore lahori punjab punjabi pakistan
  pakistani desi dhaba khana ghar adda baithak mehfil bazaar north south east west central main
  upper lower
`
    .trim()
    .split(/\s+/),
);

/** The word of a café's name that says which one it is: "Sorrel" for "Sorrel & Rye", none for "Winter Garden". */
const tellingWord = (name: string): string | undefined =>
  plain(name)
    .trim()
    .split(' ')
    .find((word) => /^[a-z][a-z0-9]+$/.test(word) && !ORDINARY_WORDS.has(word));

/** Whether a text has one of these in it, as whole words. */
export const hasWords = (text: string, words: readonly (string | null | undefined)[]): boolean =>
  words.some((some) => some && plain(some).trim() && plain(text).includes(plain(some)));

/** Whether a text says one of a café's names: all of it, or the word of it that says which café it is. */
export const namesPlace = (text: string, names: readonly (string | null | undefined)[]): boolean =>
  hasWords(text, [...names, ...names.map((name) => name && tellingWord(name))]);
