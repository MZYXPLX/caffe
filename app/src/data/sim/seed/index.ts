// The start of the simulated world (D63): today's invented data, made by the same rules as
// everything after it. Ayesha's cards are her past visits recorded at the counter, Hira is added
// at the Grove counter by phone a few minutes before the world begins, and the leaderboard is the
// invented field around Ayesha's 890 XP. Dates count back from the moment the world starts.
// One file per part. A later part (reviews, the season) gets its own seed file here, called by
// seedWorld in world.ts, so the part's worker owns its starting data.
export * from './world';
export * from './communities';
// reviews.ts has nothing yet: add `export * from './reviews';` with the first.
// season.ts has nothing yet: add `export * from './season';` with the first.
// notifications.ts has nothing yet: add `export * from './notifications';` with the first.
