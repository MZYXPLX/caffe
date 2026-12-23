// The five tab icons, drawn from the paths on the canvas TabBar board so they match it exactly.
// Lucide style: 24 grid, outline, 1.5 stroke (applied by `Icon`).
import { createLucideIcon } from 'lucide-react-native';

export const HomeTabIcon = createLucideIcon('caffe-home', [
  ['path', { d: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', key: 'a' }],
]);

export const ExploreTabIcon = createLucideIcon('caffe-explore', [
  ['path', { d: 'M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4zM9 4v13M15 6.5v13', key: 'a' }],
]);

export const CommunitiesTabIcon = createLucideIcon('caffe-communities', [
  [
    'path',
    {
      d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
      key: 'a',
    },
  ],
]);

/** Two speech bubbles. */
export const HangoutsTabIcon = createLucideIcon('caffe-hangouts', [
  [
    'path',
    {
      d: 'M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2zM18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1',
      key: 'a',
    },
  ],
]);

export const LeaderboardTabIcon = createLucideIcon('caffe-leaderboard', [
  [
    'path',
    {
      d: 'M9 21V9h6v12M3 21v-7h6M15 21v-4h6v4M2 21h20M12 3l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L9.1 5.1l2-.3z',
      key: 'a',
    },
  ],
]);
