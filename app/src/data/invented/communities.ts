// The invented communities and their events (page 12, and the Events filter on the map, 5.6 to
// 5.8). Every community and event here is made up. Communities, members and announcements go here
// too as their pages are built.
import { monthName } from '../../lib/dates';
import type { MapEvent } from '../types';
import { groveCoffee, juniper } from './cafes';
import { at } from './places';

/** An event as the boards draw it: days from the start of the world, and minutes after midnight. */
export type EventPlan = {
  id: string;
  cafeId: string;
  community: MapEvent['community'];
  /** The event's name; Margin Notes names its read after the month it is in. */
  title: string | ((start: Date) => string);
  day: number;
  starts: number;
  ends: number;
  going: number;
  capacity: number;
};

/** A community at an event: who runs it and what kind of group it is. */
const community = (name: string, kind: string) => ({
  id: name.toLowerCase().replace(/ /g, '-'),
  name,
  kind,
});

const marginNotes = community('Margin Notes', 'Book circle');
const monthlyRead = (start: Date) => `${monthName(start)} read, open discussion`;

const plan = (
  id: string,
  cafeId: string,
  who: MapEvent['community'],
  title: EventPlan['title'],
  day: number,
  starts: number,
  ends: number,
  going: number,
  capacity: number,
): EventPlan => ({ id, cafeId, community: who, title, day, starts, ends, going, capacity });

/** The event Home shows the returning customer going to: Margin Notes tonight at Juniper. */
export const MARGIN_NOTES_EVENT = 'margin-notes';

/** The week's events, as each Events board draws them (C1a to C1c). */
export const EVENT_PLANS = {
  /** C1a: Margin Notes tonight at Juniper, and a game night later in the week. */
  week: [
    plan(MARGIN_NOTES_EVENT, juniper.id, marginNotes, monthlyRead, 0, at(21), at(23), 14, 20),
    plan(
      'tuesday-boards',
      'nightjar',
      community('Tuesday Boards', 'Game night'),
      'Board games night',
      3,
      at(20),
      at(22),
      7,
      16,
    ),
  ],
  /** C1b: three events at Grove tonight, and Margin Notes on Saturday. */
  groveTonight: [
    plan(
      'open-verse',
      groveCoffee.id,
      community('Open Verse', 'Poetry'),
      'Open mic',
      0,
      at(19),
      at(21),
      11,
      30,
    ),
    plan(
      'second-draft',
      groveCoffee.id,
      community('Second Draft', 'Writing'),
      'Writing hour',
      0,
      at(20),
      at(22),
      9,
      12,
    ),
    plan(
      'night-sketch',
      groveCoffee.id,
      community('Night Sketch', 'Drawing'),
      'Sketch night',
      0,
      at(21),
      at(22, 30),
      6,
      15,
    ),
    plan('margin-notes-sat', juniper.id, marginNotes, monthlyRead, 4, at(21), at(23), 8, 20),
  ],
  /** C1c: nothing this week. */
  none: [],
} satisfies Record<string, EventPlan[]>;

export type EventSet = keyof typeof EVENT_PLANS;
