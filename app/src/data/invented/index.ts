// Invented data for dev and staging builds only (D51): the cafés, people and past visits the
// simulated world starts from (src/data/sim). Screens never import this folder: they read through
// src/data, which hands the world out only outside production.
export { cafePageIn } from './cafePages';
export {
  AT_A_CAFE_METRES,
  awaySpot,
  CITY,
  CITY_CAFES,
  cityAt,
  EVENT_PLANS,
  exploreAt,
  HOME_AREA,
  MARGIN_NOTES_EVENT,
  ON_MAP,
  POSITION,
  spotAt,
  type EventPlan,
  type EventSet,
  type InventedCity,
  type Moment,
} from './explore';
export { challengeCafesFor, challengeCountFor, challengeFor, endOfMonth, SUGGESTION } from './home';
export { rankedIn, searchIn } from './list';
export {
  AYESHA,
  AYESHA_SEASON_XP,
  BRANDS,
  brandOfCafe,
  counterStaffAt,
  fieldXp,
  HIRA,
  HIRA_ADDED_MINUTES_AGO,
  NADIA,
  PAST_VISITS,
  PEOPLE,
  rewardTextOf,
  STAFF,
  type BrandTerms,
  type PastVisit,
  type Person,
  type StaffMember,
} from './people';
