// The simulated world as the screens read it (D63): each function takes the world, the moment and
// where the customer stands, and returns a screen's shape. Pure, so it is tested without drawing.
// The customer is whoever is signed in on the phone (auth.session).
// One file per page group, so workers on different pages each own theirs. Import from here.
export * from './view';
export * from './cafes';
export * from './signInHome';
export * from './wallet';
export * from './communities';
export * from './notifications';
// Reviews have their own part in ../reviews.ts (N3): its shape, rules, reads and seed.
// season.ts has nothing yet: add `export * from './season';` with the first.
