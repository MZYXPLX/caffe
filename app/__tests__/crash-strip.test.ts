// What leaves the phone in a crash report. Every code, name and text here is invented.
import type { ErrorEvent } from '@sentry/react-native';

import {
  cleanBreadcrumb,
  cleanReport,
  NEVER_FROM_NATIVE,
  screenName,
  stripAddress,
  stripText,
} from '../src/lib/crashStrip';

const CARD = '9f2c41d07ab35e6688d1c2f3a4b5c6d7';
const TEAM = 'K7P4-8QMX-2RTN';
const LETTERS = 'QMXR-WTKP-HDVN';
const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJub2JvZHkifQ.c2lnbmF0dXJlLW9mLW5vYm9keQ';
const PERSON = '3b1f6c1e-7f0e-4a55-9a43-0c8d5f1e2a77';

describe('an address', () => {
  it.each([
    [`https://thecommotion.app/c/${CARD}`, 'https://thecommotion.app/c/*'],
    [`https://thecommotion.app/f/${CARD}?from=chat#top`, 'https://thecommotion.app/f/*'],
    [`https://thecommotion.app/i/riverreaders`, 'https://thecommotion.app/i/*'],
    [`https://thecommotion.app/go/x/y`, 'https://thecommotion.app/go/*'],
    [`https://thecommotion.app/${CARD}`, 'https://thecommotion.app/*'],
    [`caffe://l/${TEAM}`, 'caffe://l/*'],
    [`caffe://sign-in/return?code=${CARD}`, 'caffe://sign-in/*'],
    [`caffe://sign-in/return#access_token=${JWT}`, 'caffe://sign-in/*'],
    ['caffe://check-in', 'caffe://check-in'],
    [`/person/${PERSON}`, '/person/*'],
    ['/wallet', '/wallet'],
    [
      `https://someone:${CARD}@example.test/rest/v1/visits?user_id=eq.${PERSON}`,
      'https://example.test/rest/*',
    ],
    [`file:///data/user/0/app/cache/ImagePicker/${PERSON}.jpg`, 'file://*'],
  ])('%s', (address, left) => {
    expect(stripAddress(address)).toBe(left);
  });
});

describe('a message', () => {
  it.each([
    [
      `Could not open https://thecommotion.app/i/${CARD}?from=x`,
      'Could not open https://thecommotion.app/i/*',
    ],
    [`No route for /l/${TEAM}`, 'No route for /l/*'],
    [`No route for l/${LETTERS}`, 'No route for l/*'],
    [`Refused: ${TEAM}`, 'Refused: [removed]'],
    [`Refused: ${LETTERS}`, 'Refused: [removed]'],
    [`Bearer ${JWT} expired`, 'Bearer [removed] expired'],
    [`${JWT} expired`, '[removed] expired'],
    ['The PIN 4821 is wrong', 'The PIN [removed] is wrong'],
    ['Sent 493027 again', 'Sent [removed] again'],
    ['code=abcdef&next=1', 'code=[removed]'],
    ['Pay to +92 300 0000000 now', 'Pay to [removed] now'],
    ['No account for someone@example.test here', 'No account for [removed] here'],
    ['Could not send "Shall we meet at my place"', 'Could not send [removed]'],
    ["Could not send 'it's at the blue house", 'Could not send [removed]'],
    ['Could not send “see you at eight”', 'Could not send [removed]'],
    ['Could not send ملتے ہیں', 'Could not send [removed]'],
    ['JSON Parse error: Unexpected token: meet me', 'JSON Parse error: Unexpected token'],
    ['The status was 500', 'The status was 500'],
    ['The simulated world has not loaded', 'The simulated world has not loaded'],
  ])('%s', (text, left) => {
    expect(stripText(text).replace(/\s+/g, ' ').trim()).toBe(left);
  });

  it("keeps a name from our own code only in the engine's messages", () => {
    expect(stripText("Cannot read property 'photo' of undefined", true)).toBe(
      "Cannot read property 'photo' of undefined",
    );
    expect(stripText("Cannot read property 'photo' of undefined")).toBe(
      'Cannot read property [removed] of undefined',
    );
    expect(stripText("Cannot read property 'two words' of undefined", true)).toBe(
      'Cannot read property [removed] of undefined',
    );
    expect(stripText(`Cannot read property '${CARD}' of undefined`, true)).not.toContain(CARD);
  });

  it('is short, however long the error was', () => {
    expect(stripText('word '.repeat(5000)).length).toBeLessThanOrEqual(240);
  });
});

describe('a screen', () => {
  it('is named after its file, never after what stands in the address', () => {
    expect(screenName(['(tabs)', 'communities', '[id]'])).toBe('(tabs)/communities/[id]');
    expect(screenName(['sign-in', 'phone'])).toBe('sign-in/phone');
    expect(screenName(['i', CARD])).toBe('i/*');
    expect(screenName([])).toBe('home');
  });

  it('is the only thing kept of what happened before', () => {
    expect(cleanBreadcrumb({ category: 'console', message: 'hello' })).toBeNull();
    expect(
      cleanBreadcrumb({ category: 'fetch', data: { url: `https://x.test/${CARD}` } }),
    ).toBeNull();
    expect(cleanBreadcrumb({ category: 'touch', message: 'Shall we meet' })).toBeNull();
    expect(
      cleanBreadcrumb({
        category: 'screen',
        message: `i/${CARD}`,
        timestamp: 5,
        data: { code: CARD },
      }),
    ).toEqual({ category: 'screen', level: 'info', message: 'i/*', timestamp: 5 });
  });
});

describe('a report', () => {
  const REVIEW = 'The flat white was cold';
  const PLACE = 'House 12, the lane behind the park';
  const full = {
    type: undefined,
    event_id: 'a'.repeat(32),
    timestamp: 1,
    platform: 'javascript',
    level: 'fatal',
    environment: 'staging',
    message: `Opened caffe://i/${CARD}`,
    transaction: `/i/${CARD}`,
    server_name: "Somebody's phone",
    user: {
      id: PERSON,
      email: 'someone@example.test',
      username: 'Some Body',
      ip_address: '10.1.2.3',
    },
    request: { url: `https://thecommotion.app/c/${CARD}`, headers: { Authorization: JWT } },
    extra: { review: REVIEW, __serialized__: { place: PLACE } },
    modules: { x: '1' },
    tags: { screen: 'i/[code]', update: 'built-in', person: PERSON },
    contexts: {
      device: { model: 'SM-A155F', name: "Somebody's phone", id: PERSON, timezone: 'Asia/Karachi' },
      os: { name: 'Android', version: '15' },
      culture: { locale: 'en_PK' },
      state: { state: { value: { chat: REVIEW } } },
    },
    breadcrumbs: [
      { category: 'console', message: REVIEW },
      { category: 'xhr', data: { url: `https://x.test/rest/v1/chat_messages?id=eq.${PERSON}` } },
      { category: 'screen', message: '(tabs)/wallet', timestamp: 1 },
    ],
    exception: {
      values: [
        {
          type: 'TypeError',
          value: `Cannot read property 'photo' of ${CARD}`,
          mechanism: { type: 'onerror', handled: false, data: { url: `/i/${CARD}` } },
          stacktrace: {
            frames: [
              {
                filename: 'app:///index.android.bundle',
                abs_path: `/data/${PERSON}/index.android.bundle`,
                function: 'openChat',
                lineno: 1,
                colno: 42,
                in_app: true,
                context_line: PLACE,
                vars: { text: REVIEW },
              },
            ],
          },
        },
        { type: PLACE, value: `Could not send "${REVIEW}"` },
      ],
    },
  } as unknown as ErrorEvent;

  it('holds no code, person, place or text', () => {
    const sent = JSON.stringify(cleanReport(full));
    for (const secret of [
      CARD,
      PERSON,
      JWT,
      REVIEW,
      PLACE,
      'Some Body',
      'Somebody',
      'example.test',
      '10.1.2.3',
      'Karachi',
    ]) {
      expect(sent).not.toContain(secret);
    }
  });

  it('still says what went wrong, where, and on which phone', () => {
    const report = cleanReport(full)!;
    expect(report).not.toHaveProperty('user');
    expect(report).toMatchObject({
      level: 'fatal',
      message: 'Opened caffe://i/*',
      tags: { screen: 'i/[code]', update: 'built-in' },
      contexts: { device: { model: 'SM-A155F' }, os: { name: 'Android', version: '15' } },
      breadcrumbs: [{ category: 'screen', message: '(tabs)/wallet' }],
    });
    const [first, second] = report.exception!.values!;
    expect(first).toEqual({
      type: 'TypeError',
      value: "Cannot read property 'photo' of [removed]",
      mechanism: { type: 'onerror', handled: false },
      stacktrace: {
        frames: [
          {
            filename: 'app:///index.android.bundle',
            function: 'openChat',
            lineno: 1,
            colno: 42,
            in_app: true,
          },
        ],
      },
    });
    expect(second).toMatchObject({ type: 'Error', value: 'Could not send [removed]' });
  });

  it('is not sent at all when it cannot be cleaned', () => {
    const broken = { type: undefined, exception: { values: [null] } } as unknown as ErrorEvent;
    expect(cleanReport(broken)).toBeNull();
  });
});

describe("a crash of the phone's own code", () => {
  const leftOut = (message: string) => NEVER_FROM_NATIVE.some((rule) => rule.test(message));

  it.each([
    `Invalid address https://thecommotion.app/c/${CARD}`,
    'No activity for caffe://i/abc',
    'Bad query ?code=abc',
    `Unknown person ${PERSON}`,
    `Unknown card ${CARD}`,
    'No account someone@example.test',
  ])('is left out: %s', (message) => {
    expect(leftOut(message)).toBe(true);
  });

  it.each([
    'Segfault',
    "Attempt to invoke virtual method 'int java.lang.String.length()' on a null object reference",
    'com.facebook.react.bridge.ReactNoCrashSoftExceptionWithALongName: expo.modules.Thing@1a2b3c',
    'Failed to allocate a 1048592 byte allocation with 25165824 free bytes',
  ])('is reported: %s', (message) => {
    expect(leftOut(message)).toBe(false);
  });
});
