// Sends an iPhone to the App Store and an Android phone to Google Play. The addresses are links the
// build wrote into the page (config.json); while a store has none there is no link and nobody moves.
function deviceOf(agent, touchPoints) {
  if (/android/i.test(agent)) return 'android';
  if (/iphone|ipad|ipod/i.test(agent)) return 'ios';
  // An iPad says it is a Mac, but no Mac has a touch screen.
  if (/macintosh/i.test(agent) && touchPoints > 1) return 'ios';
  return 'computer';
}

if (typeof module !== 'undefined') {
  module.exports = { deviceOf };
} else {
  const device = deviceOf(navigator.userAgent, navigator.maxTouchPoints);
  const link = document.querySelector(`a[data-store="${device}"]`);
  if (link) {
    document.getElementById('status').textContent =
      `Opening ${link.textContent}. If nothing happens, use the button below.`;
    location.replace(link.href);
  }
}
