// The shapes screens read. They say what a screen needs, not how the server stores it, so the
// invented source and the server source (M5 to M11) can both fill them.
// One file per page group, so workers on different pages each own theirs. Import from here.
export * from './cafes';
export * from './signInHome';
export * from './wallet';
export * from './season';
export * from './communities';
export * from './reviews';
// notifications.ts has no shapes yet: add `export * from './notifications';` with the first.
