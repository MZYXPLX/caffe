// The real Sentry package with our options, and everything it hands over to be sent. Nothing leaves
// the machine. Every code, name and text here is invented.
import * as Sentry from '@sentry/react-native';

import { reportOptions } from '../src/lib/crashReports';

const CODE = '9f2c41d07ab35e6688d1c2f3a4b5c6d7';
const PERSON = '3b1f6c1e-7f0e-4a55-9a43-0c8d5f1e2a77';
const TEXT = 'Shall we meet at the blue house';

const sent: string[] = [];

beforeAll(() => {
  Sentry.init({
    ...reportOptions('https://key@example.test/1'),
    transport: () => ({
      send: async (envelope) => {
        sent.push(JSON.stringify(envelope));
        return {};
      },
      flush: async () => true,
    }),
  });
});

afterAll(() => Sentry.close());

it('runs only the parts that catch an error and describe it', () => {
  const parts = Sentry.getClient()!
    .getOptions()
    .integrations.map((part) => part.name);
  // On a phone DeviceContext joins them: the phone's model and system.
  expect(parts.sort()).toEqual([
    'DebugMeta',
    'Dedupe',
    'EventOrigin',
    'NativeLinkedErrors',
    'ReactNativeErrorHandlers',
    'ReactNativeInfo',
    'Release',
    'RewriteFrames',
    'SdkInfo',
  ]);
});

it('sends an error without a code, a person or a text', async () => {
  Sentry.setUser({ id: PERSON, email: 'someone@example.test' });
  Sentry.setExtra('review', TEXT);
  Sentry.setContext('place', { address: TEXT });
  Sentry.setTag('person', PERSON);
  Sentry.setTag('screen', 'i/[code]');
  Sentry.addBreadcrumb({ category: 'console', message: TEXT });
  Sentry.addBreadcrumb({ category: 'fetch', data: { url: `https://example.test/?code=${CODE}` } });
  Sentry.addBreadcrumb({ category: 'screen', message: '(tabs)/wallet' });
  const cause = new Error(`Could not send "${TEXT}"`);
  Sentry.captureException(
    Object.assign(new Error(`Could not open https://thecommotion.app/i/${CODE}`), { cause }),
    { attachments: [{ filename: 'screen.txt', data: TEXT }] },
  );
  await Sentry.flush();

  expect(sent).toHaveLength(1);
  const [report] = sent;
  for (const secret of [CODE, PERSON, TEXT, 'someone@example.test']) {
    expect(report).not.toContain(secret);
  }
  expect(report).toContain('Could not open https://thecommotion.app/i/*');
  expect(report).toContain('i/[code]');
  expect(report).toContain('(tabs)/wallet');
  // Sentry is told not to work out the internet address either.
  expect(report).toContain('"infer_ip":"never"');
});

it('sends nothing about speed or visits', async () => {
  sent.length = 0;
  Sentry.startSpan({ name: 'a screen' }, () => undefined);
  await Sentry.flush();
  expect(sent).toEqual([]);
});
