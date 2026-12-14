import type {
  CafePage,
  CounterInvite,
  Explore,
  ExploreScenario,
  Home,
  HomeScenario,
} from './types';

/**
 * Where screen data comes from. Every read is asynchronous, so a screen written for invented
 * data keeps working when the server takes over. Later steps add reads here.
 */
export type DataSource = {
  /** The invite a counter-added customer opened, or null when there is none. */
  counterInvite(id: string): Promise<CounterInvite | null>;
  /** What Home shows. The scenario picks an invented customer; a real source ignores it. */
  home(scenario: HomeScenario): Promise<Home | null>;
  /** The cafés on the Explore map. */
  explore(scenario: ExploreScenario): Promise<Explore | null>;
  /** One café's full page, or null when there is no such café. */
  cafePage(id: string, scenario: ExploreScenario): Promise<CafePage | null>;
};

/** Knows nothing. What a production build reads until the server source exists. */
export const emptySource: DataSource = {
  counterInvite: async () => null,
  home: async () => null,
  explore: async () => null,
  cafePage: async () => null,
};
