/* global afterAll, beforeEach */
// Each test starts with nothing on the phone and no simulated world in memory (D63). The store is
// asked for here, at test time, so a test file's own mocks apply to it.
beforeEach(() => {
  require('expo-secure-store').__reset();
  require('./src/data/sim/store').forgetWorldForTests();
  require('./src/lib/savedReads').forgetSavedForTests();
  require('./src/lib/connection').forgetConnectionForTests();
});

// Nothing is left waiting to be saved once a file's tests are over.
afterAll(() => {
  require('./src/data/sim/store').forgetWorldForTests();
});
