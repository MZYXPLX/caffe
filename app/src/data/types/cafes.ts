// Cafés, the Explore map, the café page, ranked lists and search (pages 5 and 8).
import type { CafeLook } from '../../lib/cafeIcon';
import type { MapEvent } from './communities';
import type { CafeReview } from './reviews';

export type Cafe = {
  id: string;
  name: string;
  /**
   * Its building and paint, the same on every screen (D65), as the server sends them. `cafeLook`
   * gives a café without one a fixed look from its id.
   */
  look?: CafeLook;
  /** Neighbourhood, for example "Gulberg III". */
  area: string;
  city: string;
  /** The short name, as on "Check in at Grove". */
  shortName: string;
};

/** A spot on the ground in Lahore, in degrees. */
export type Place = { lat: number; lon: number };

/** A café as the map shows it, with what it means to this customer. */
export type MapCafe = Cafe &
  Place & {
    /** Opening hours in minutes after midnight. */
    opens: number;
    closes: number;
    /**
     * False: nobody has told us this café's hours, and `opens` and `closes` are the general ones the team
     * sets for all such cafés ("Not confirmed"). Left out only by data written by hand: confirmed.
     */
    hoursConfirmed?: boolean;
    /** Slots on this café's punch card; null for a café without one (lib/cafe `hasCard`). */
    slots: number | null;
    /** Punches on the customer's card here; null if they hold none. */
    punches: number | null;
    /**
     * A reward waits here. Left out only by data written by hand, where a full card says it
     * (lib/map/cafes `rewardReady`). Null while only a copy is known.
     */
    rewardReady?: boolean | null;
    /** A visit here counts toward a challenge the customer has under way. */
    challenge: boolean;
    /** That challenge's short title, for the card on the map (11.3). */
    challengeTitle?: string;
    /** The walk from where the customer is; null with location off. */
    walkMinutes: number | null;
    /** Average stars from reviews, 1 to 5; null with no reviews. */
    rating: number | null;
    /** Reviews from verified visits. A café is ranked from 5 (see lib/cafe). */
    reviews: number;
    /** Its place per neighbourhood and in the city; null until it is ranked. */
    rank: CafeRank | null;
    /** How busy it is and how new: for the additions on the map (4.3 to 4.5). */
    activity?: CafeActivity;
  };

/** What the map's additions read: check-ins, days since it has a card, cafés around it. */
export type CafeActivity = {
  checkInsLastHour: number;
  /** The simulated world's count, which ranks a café among its neighbours. */
  checkInsThisMonth?: number;
  /** The server's answer in place of that count: in the top 3 of an area with 10 or more cafés. */
  popular?: boolean;
  /** Since the café has its punch card; null without one, which is never "new". */
  daysSinceJoined: number | null;
  /** Cafés in its neighbourhood, with a card or without: top rated and popular need 10 or more. */
  cafesInArea: number;
};

/** "#2 in Gulberg · #14 in Lahore". Rank is never paid for. */
export type CafeRank = { area: string; inArea: number; inCity: number };

export type Explore = {
  /** The neighbourhood being browsed. */
  area: string;
  city: string;
  /** Where the customer is; null with location off. */
  position: Place | null;
  /** Minutes after midnight, now. */
  clock: number;
  /** Every café near enough to show, in no particular order. */
  cafes: MapCafe[];
  /** Community events at these cafés from today to the end of the week (Events on, C1a to C1c). */
  events: MapEvent[];
};

/** A neighbourhood with partner cafés, and how many it has (canvas 5b: "Gulberg III, 12 cafés"). */
export type Neighbourhood = { name: string; cafes: number };

/** Which cafés a ranked list holds: the customer's own neighbourhood, one named, or the city. */
export type ListScope = { kind: 'nearby' } | { kind: 'area'; area: string } | { kind: 'city' };

/**
 * A ranked list of cafés (canvas 5a). Cafés are ranked per neighbourhood and per city from
 * verified visitors' reviews; rank is never paid for (CLAUDE.md, Ranking).
 */
export type RankedCafes = {
  /** The neighbourhood ranked; null when the list is the whole city. */
  area: string | null;
  city: string;
  /** Minutes after midnight, now. */
  clock: number;
  /** Where the customer is; null with location off. */
  position: Place | null;
  /**
   * The ranked cafés best first, by place in the neighbourhood (or the city), then the cafés too
   * new to rank, the most reviewed first.
   */
  cafes: MapCafe[];
};

/** What a search for cafés or neighbourhoods finds (canvas 5b, and 5c when it finds nothing). */
export type CafeSearch = {
  query: string;
  /** The whole city, when the search is empty or names it: "All of Lahore". */
  city: Neighbourhood | null;
  /** Neighbourhoods whose names match, the most cafés first; every one when the search is empty. */
  neighbourhoods: Neighbourhood[];
  /** Every café in the first neighbourhood found, best ranked first; null when none was found. */
  inArea: { area: string; cafes: MapCafe[] } | null;
  /** Cafés whose names match, best ranked in the city first, leaving out those in `inArea`. */
  named: MapCafe[];
  /** Minutes after midnight, now. */
  clock: number;
};

/** What the full café page adds to the map's facts (canvas 4e). */
export type CafeDetails = {
  description: string | null;
  address: string;
  /** The café's phone, for Call (8.6); invented in dev and staging. */
  phone?: string;
  /** Captions of marked placeholders, until the café supplies its own photos. */
  photos: string[];
  /** Opening hours by days, the general ones where `cafe.hoursConfirmed` is false; `today` marks today's row. */
  week: { days: string; hours: string; today: boolean }[];
  /** The card in the café's own words, for example "6 punches = 1 standard drink"; null without a card. */
  rewardText: string | null;
  /** Average stars for each part; null until it has reviews. */
  scores: { coffee: number; atmosphere: number; service: number } | null;
  /** Review tags and how many reviews chose each. */
  tags: { label: string; count: number }[];
  /** The latest reviews, newest first. */
  reviews: CafeReview[];
};

/** Everything the full café page shows: the café as the map knows it, the moment, and more. */
export type CafePage = {
  cafe: MapCafe;
  /** Minutes after midnight, now. */
  clock: number;
  /** Where the customer is; null with location off. */
  position: Place | null;
  details: CafeDetails;
  /** Events at the café this week: one on for checking in opens "Check in" while it is closed (D73). */
  events?: MapEvent[];
};
