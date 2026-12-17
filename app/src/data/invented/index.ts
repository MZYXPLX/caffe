// Invented data for dev and staging builds only (D51): the cafés, people and past visits the
// simulated world starts from (src/data/sim). Screens never import this folder: they read through
// src/data, which hands the world out only outside production.
export { cafePageIn } from './cafePages';
export { EVENT_PLANS, MARGIN_NOTES_EVENT, type EventPlan, type EventSet } from './communities';
export {
  AT_A_CAFE_METRES,
  awaySpot,
  CITY,
  CITY_CAFES,
  cityAt,
  exploreAt,
  HOME_AREA,
  ON_MAP,
  POSITION,
  spotAt,
  type InventedCity,
  type Moment,
} from './explore';
export {
  challengeCafesFor,
  CHALLENGES,
  challengeTemplate,
  endOfMonth,
  fieldHidden,
  fieldName,
  fieldXp,
  isFieldPerson,
  JOINED_DAY,
  laterField,
  PAST_RESULTS,
  SEASON_VISITS,
  SUGGESTION,
  type ChallengeKind,
  type ChallengeTemplate,
  type PastResult,
} from './season';
export { rankedIn, searchIn } from './list';
export {
  AYESHA,
  AYESHA_SEASON_XP,
  BRANDS,
  brandOfCafe,
  counterStaffAt,
  HINA,
  HIRA,
  HIRA_ADDED_MINUTES_AGO,
  PAST_VISITS,
  PEOPLE,
  rewardTextOf,
  STAFF,
  type BrandTerms,
  type PastVisit,
  type Person,
  type StaffMember,
} from './people';
// notifications.ts has nothing yet: export from it here with the first. Reviews are in sim/reviews.ts.
