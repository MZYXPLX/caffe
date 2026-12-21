// Put in front of the test bundle only, never the app's. The emulator translates the build's arm64
// libraries, and the translation gets one instruction wrong that the JavaScript engine uses for
// Math.random: it returns huge numbers instead of 0 to 1 (a sign-in code came out as 9.3e+24).
(function () {
  var state = Date.now() >>> 0 || 1;
  Math.random = function () {
    state = (state ^ (state << 13)) >>> 0;
    state = (state ^ (state >>> 17)) >>> 0;
    state = (state ^ (state << 5)) >>> 0;
    return state / 4294967296;
  };
})();
