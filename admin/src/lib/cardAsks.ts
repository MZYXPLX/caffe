// The list of cafés and who asked for a punch card where: the answers of team_cafes and team_card_asks
// (supabase/README.md, "Asking for a punch card, and giving one"). Numbers only, never who.

import type { CafeStatusValue } from './validation/cafe';
import { wholeNumber } from './validation/form';

export type TeamCafe = {
  id: string;
  name: string;
  brand: string | null;
  area: string;
  city: string;
  status: CafeStatusValue;
  has_card: boolean;
  staff: number;
  has_owner: boolean;
  asked: number;
};
export type TeamCafes = { total: number; cafes: TeamCafe[] };

export type AskMonth = { month: string; asked: number };
export type CafeAsks = {
  id: string;
  name: string;
  area: string;
  city: string;
  status: CafeStatusValue;
  has_card: boolean;
  /** Everybody who ever asked. */
  asked: number;
  /** Who would be told if it got its card now. */
  waiting: number;
  /** The newest first. */
  months: AskMonth[];
};
/** `people`: how many different people would be told if all of these cafés got their card. */
export type CardAsks = { total: number; people: number; cafes: CafeAsks[] };

export const PAGE_SIZE = 50;
/** As many cafés as team_give_card takes in one go. */
export const GIVE_MAX = 100;

type Param = string | string[] | undefined;

/** One value of the address, or '' when it is missing or there twice. */
export const oneOf = (value: Param): string => (typeof value === 'string' ? value.trim() : '');

/** The page asked for, from 1. */
export const pageOf = (value: Param): number => wholeNumber(oneOf(value)) || 1;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The cafés ticked in the list, each once. */
export function chosenCafes(value: Param): string[] {
  const all = value === undefined ? [] : typeof value === 'string' ? [value] : value;
  return [...new Set(all.filter((id) => UUID.test(id)))].slice(0, GIVE_MAX);
}

export const peopleCount = (n: number): string => (n === 1 ? '1 person' : `${n} people`);

/** Shown before a card is given. */
export const willBeTold = (n: number): string =>
  n === 0 ? 'Nobody asked, so nobody will be told.' : `${peopleCount(n)} will be told.`;

/** Shown once it is given. */
export const wereTold = (n: number): string =>
  n === 0 ? 'Nobody was told.' : `${peopleCount(n)} ${n === 1 ? 'was' : 'were'} told.`;

const monthFormat = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "Dec 2026: 5, Nov 2026: 2" */
export const monthsLine = (months: AskMonth[]): string =>
  months
    .map(({ month, asked }) => `${monthFormat.format(new Date(`${month}-01T00:00:00Z`))}: ${asked}`)
    .join(', ');
