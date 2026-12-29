// The Leaderboard is hidden (lib/leaderboardShown). With it on, its pages, and Home and Profile with their
// parts about it, still land in their outlines.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
require('./outline-layout.test');
