// The simulated world's parts (D63). Each part is plain data, saved on its own and given its own
// version, so a later step can add a part (communities, events, RSVPs, reviews, challenges,
// seasons) without wiping the others. Dates are ISO strings; times in rules are milliseconds.
// One file per part, so workers on different pages each own theirs. Import from here.
export * from './world';
export * from './auth';
export * from './counter';
export * from './door';
export * from './loyalty';
export * from './inbox';
export * from './catalogue';
export * from './communities';
// Reviews have their own part in ../reviews.ts (N3): its shape, rules, reads and seed.
export * from './season';
export * from './person';
export * from './pages';
export * from './verification';
export * from './friends';
export * from './chats';
export * from './checkIns';
export * from './hangouts';
export * from './payments';
