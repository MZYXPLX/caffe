// The person page (7.12 to 7.32, D98) and keeping people safe (D117): somebody's page as this
// person may see it, their own page to change, blocking, hiding and reporting. The server half is
// docs/contracts/people.md.

/** `uri` is null for a photo of an invented person: a marked placeholder shows. */
export type PagePhoto = { id: string; uri: string | null };
/** `key` names the prompt, `prompt` is its words. */
export type PagePrompt = { key: string; prompt: string; answer: string };
export type PageCommunity = { id: string; name: string; kind: string };

export type OpenPage = {
  state: 'open';
  /** The reader's own page, as others see it (7.22). */
  you: boolean;
  /** In full: only the page shows it. */
  name: string;
  initials: string;
  /** The white tick: a barista has scanned this person. Null while only a copy is known. */
  scanned: boolean | null;
  /** Null together when no home neighbourhood is set. */
  area: string | null;
  city: string | null;
  /** In order, the first is the main one. */
  photos: PagePhoto[];
  prompts: PagePrompt[];
  communities: PageCommunity[];
  /** The ones both are in, where both show their name. */
  shared: { id: string; name: string }[];
  /** Null when the person hides from the leaderboard. `rank` null: not ranked yet. */
  season: { xp: number; rank: number | null } | null;
  /** The month they joined, "2026-06". */
  since: string;
  cafeVisits: number;
  hangouts: number;
};

export type PersonPage =
  | OpenPage
  /** 7.18. */
  | { state: 'private'; name: string; initials: string }
  /** 7.19. */
  | { state: 'left' }
  /** One of the two hid or blocked the other, or they share no hangout. It never says which. */
  | { state: 'unavailable' };

export type PageAudience = 'everyone' | 'hangouts';

/** What Edit your page needs (7.23 to 7.25). */
export type MyPage = {
  audience: PageAudience;
  photos: PagePhoto[];
  prompts: PagePrompt[];
  /** The prompts to pick from (7.24), in their order. */
  choices: { key: string; prompt: string }[];
  /** "Gulberg III, Lahore", or null for none. */
  area: string | null;
  /** Every community they are in, and whether their name shows there. */
  communities: (PageCommunity & { shown: boolean })[];
};

/** Before a first hangout, photo or message (D117), and the nudge (7.28). */
export type MeetingAccess = {
  /** The version of the terms to accept, or null when there is nothing to accept. */
  terms: string | null;
  /** The team stopped this person from hangouts, photos and messages: why, in its words. */
  suspended: string | null;
  /** 7.28 is due. */
  askPhoto: boolean;
};

/** The request a page is opened from (7.15). */
export type JoinAsk = {
  id: string;
  firstName: string;
  note: string;
  /** No places left: Accept is grey. */
  full: boolean;
  /** They took it back while the page was open. */
  withdrawn: boolean;
};

/** Somebody the person blocked. The first name only. */
export type BlockedPerson = { id: string; name: string; initials: string };

/** 7.20 shows these five, in this order. */
export const PERSON_REPORT_REASONS = [
  'Not their own photo',
  'Rude or hateful',
  'Asks for money or sells something',
  'Makes me feel unsafe',
  'Something else',
] as const;
export type PersonReportReason = (typeof PERSON_REPORT_REASONS)[number];

export const PAGE_LIMITS = { photos: 6, prompts: 3, answer: 80, reportNote: 300 } as const;

/** A photo cut to the frame (7.26). `bytes` are what is sent; null for the preview's placeholder. */
export type ReadyPhoto = { uri: string | null; bytes: Uint8Array | null };

/**
 * Why a change was refused: terms, suspended, six_photos, three_prompts, words, contact, no_file,
 * not_found, changed, removed.
 */
export type PeopleResult = { ok: true } | { ok: false; reason: string };

export type PeopleSource = {
  /** Somebody's page; null where there is no data. */
  person(id: string): Promise<PersonPage | null>;
  /** The person's own page, as others see it (7.22). */
  own(): Promise<PersonPage | null>;
  myPage(): Promise<MyPage | null>;

  // Each saves at once, and Undo is within a minute (7.23).
  setAudience(audience: PageAudience): Promise<PeopleResult>;
  /** Goes last. */
  addPhoto(photo: ReadyPhoto): Promise<PeopleResult>;
  removePhoto(id: string): Promise<PeopleResult>;
  /** Undo: the photo is back in its place. */
  restorePhoto(id: string): Promise<PeopleResult>;
  /** Every photo once, in the new order. */
  orderPhotos(ids: string[]): Promise<PeopleResult>;
  /** Adds or changes the answer; after a removal it is back in its place. */
  setPrompt(key: string, answer: string): Promise<PeopleResult>;
  removePrompt(key: string): Promise<PeopleResult>;

  access(): Promise<MeetingAccess | null>;
  /** Accepts the terms and confirms being 18 or over. */
  acceptTerms(version: string): Promise<PeopleResult>;
  /** 7.28 was on screen: it never shows again. */
  photoAsked(): Promise<void>;

  /** The two see nothing of each other from now on. */
  block(id: string): Promise<PeopleResult>;
  unblock(id: string): Promise<PeopleResult>;
  /** For this person only, and the two cannot open each other's page (7.17). */
  hide(id: string): Promise<PeopleResult>;
  /** The newest first. */
  blocked(): Promise<BlockedPerson[] | null>;
  reportPerson(id: string, reason: PersonReportReason, note: string): Promise<PeopleResult>;
  reportPhoto(id: string, reason: PersonReportReason, note: string): Promise<PeopleResult>;

  /** The request the page is opened from (7.15). Null until hangouts are on the server. */
  joinAsk(id: string): Promise<JoinAsk | null>;
  answerAsk(id: string, accept: boolean): Promise<PeopleResult>;
};

const no = async () => null;
const refused = async () => ({ ok: false as const, reason: 'no_data' });

export const emptyPeople: PeopleSource = {
  person: no,
  own: no,
  myPage: no,
  setAudience: refused,
  addPhoto: refused,
  removePhoto: refused,
  restorePhoto: refused,
  orderPhotos: refused,
  setPrompt: refused,
  removePrompt: refused,
  access: no,
  acceptTerms: refused,
  photoAsked: async () => {},
  block: refused,
  unblock: refused,
  hide: refused,
  blocked: no,
  reportPerson: refused,
  reportPhoto: refused,
  joinAsk: no,
  answerAsk: refused,
};
