/**
 * Whether the Leaderboard shows: the ranking of people and of communities, challenges, season results,
 * and XP anywhere in the app. False, in every build (the owner, 26 Dec 2026): four tabs, and no screen,
 * line or spoken label says anything about them. The server keeps counting, and its notices have their
 * own switch, private.leaderboard_shown(). Café rankings are no part of it. True brings all of it back
 * as it was built. Everything reads it from firstVersion.ts. Typed as a boolean, so both ways are
 * checked.
 */
export const LEADERBOARD_SHOWN: boolean = false;
