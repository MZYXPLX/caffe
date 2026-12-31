// The big polaroid with who somebody is on its white (7.12 to 7.32): where its words go when they do not fit
// as drawn, what is read out of it, and that its colours are only on it.
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { render, screen } from '@testing-library/react-native';
import { StyleSheet, View, type TextStyle } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BigPrint, fitBigPrint, useBigPrint } from '../src/components/people/BigPrint';
import { colors, pushPin } from '../src/theme';
import { find, layOut, type Box, type Json } from '../testing/layout';

const USUAL = { width: 390, height: 844, scale: 2, fontScale: 1 };
const mockPhone = { ...USUAL };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockPhone,
}));
beforeEach(() => Object.assign(mockPhone, USUAL));

type Somebody = {
  name: string;
  area?: string | null;
  tick?: boolean;
  private?: boolean;
  photo?: string | null;
};
function Print({
  name,
  area = 'Gulberg',
  tick = true,
  private: closed = false,
  photo = null,
}: Somebody) {
  return (
    <View testID="around">
      <BigPrint
        fit={useBigPrint(name, tick)}
        picture={{ uri: photo }}
        initials="OF"
        name={name}
        tick={tick ? () => {} : undefined}
        from={closed ? undefined : { area, city: 'Lahore', since: '2026-06' }}
      />
    </View>
  );
}
const open = (somebody: Somebody) =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: mockPhone.width, height: mockPhone.height },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <Print {...somebody} />
    </SafeAreaProvider>,
  );
async function lay(somebody: Somebody, phone: Partial<typeof USUAL> = {}) {
  Object.assign(mockPhone, phone);
  await open(somebody);
  const boxes = layOut(find(screen.toJSON() as unknown as Json, 'around')!, mockPhone);
  const words = (box: Box) =>
    (box.node.children ?? []).filter((one) => typeof one === 'string').join('');
  return {
    at: (id: string) => boxes.find((box) => box.node.props.testID === id)!,
    said: (text: string) => boxes.find((box) => words(box) === text)!,
  };
}
const foot = (box: Box) => box.y + box.height;
const end = (box: Box) => box.x + box.width;
const styleOf = (box: Box): TextStyle =>
  StyleSheet.flatten(box.node.props.style as TextStyle) ?? {};
const sizeOf = (box: Box) => styleOf(box).fontSize;

describe('the measures of the big polaroid', () => {
  const around = { width: 390, height: 844, scale: 1, top: 44, bottom: 0 };
  it.each([
    ['at 390 wide', around, { width: 348, inside: 312, photo: 340, paper: 474, tilt: 2.2 }],
    ['at 360 wide', { ...around, width: 360 }, { width: 322, inside: 288, photo: 314, paper: 445 }],
    [
      'with large text',
      { ...around, width: 360, height: 1200, scale: 2 },
      { width: 330, inside: 300, photo: 304, tilt: 1.2 },
    ],
  ])('are those of the boards %s', (_, phone, measures) => {
    expect(fitBigPrint('Omar Farooq', true, phone)).toMatchObject(measures);
  });

  it('takes the room for the name from the photo, and only then from the name', () => {
    const low = { width: 360, height: 640, scale: 2, top: 24, bottom: 217 };
    const usual = fitBigPrint('Omar Farooq', true, { ...low, height: 1200 });
    const short = fitBigPrint('Omar Farooq', true, low);
    expect(short.photo).toBeLessThan(usual.photo);
    // The photo keeps the head in it, and the name stays larger than at the usual text size.
    for (const name of ['Omar Farooq', 'Syeda Fatima Chaudhry']) {
      const short = fitBigPrint(name, true, low);
      expect(short.photo).toBeGreaterThanOrEqual(0.62 * short.inside);
      expect(short.photo).toBeLessThan(0.62 * short.inside + 12);
      expect(short.name.fontSize).toBeGreaterThan(44);
    }
  });
});

describe('the name with larger text', () => {
  it('keeps the tail of a letter clear of the buttons on a low phone', () => {
    // Accept over Decline, with the largest text and the phone's own bars.
    const low = { width: 360, height: 640, scale: 2, top: 24, bottom: 196 };
    const { edge, photo, over, name } = fitBigPrint('Omar Farooq', true, low);
    const foot = low.top + 60 + edge + photo + over + 2 * name.lineHeight;
    // The q of Lora comes 0.08 of its size under its line.
    expect(foot + name.fontSize * 0.08).toBeLessThanOrEqual(low.height - low.bottom - 8);
    expect(photo).toBeGreaterThanOrEqual(0.62 * 300);
  });

  const around = { width: 390, height: 844, scale: 1, top: 24, bottom: 24 };
  it('stays on its line with somewhat larger text, and is as large as the print allows with large', () => {
    const at = (scale: number, name = 'Omar Farooq') =>
      fitBigPrint(name, true, { ...around, scale }).name.fontSize;
    expect(at(1)).toBe(44);
    expect(at(1.3)).toBeGreaterThanOrEqual(44);
    expect(at(1.3)).toBeLessThan(48);
    expect(at(1.3, 'Hira Javed')).toBeGreaterThan(50);
    // The board has 76 at 360 wide.
    expect(
      fitBigPrint('Omar Farooq', true, { ...around, width: 360, scale: 2 }).name,
    ).toMatchObject({
      fontSize: 77,
      lineHeight: 86,
    });
  });
});

describe('what is written on it', () => {
  it('has a name that fits on one line, the tick behind it and the date at the end', async () => {
    const { at, said } = await lay({ name: 'Omar Farooq' });
    expect(said('Farooq').y).toBe(said('Omar').y);
    expect(sizeOf(said('Farooq'))).toBe(44);
    expect(at('page-tick').x).toBeLessThan(end(said('Farooq')));
    expect(said('Since Jun 2026').y).toBe(said('Gulberg, Lahore').y);
    expect(end(said('Since Jun 2026'))).toBeCloseTo(end(at('page-picture')), 0);
    expect(at('page-photo').height).toBe(474);
  });

  it('puts a long name on two lines, a little smaller, and grows for it', async () => {
    const { at, said } = await lay({ name: 'Fatima Chaudhry' });
    expect(sizeOf(said('Chaudhry'))).toBe(36);
    expect(said('Chaudhry').y).toBeGreaterThanOrEqual(foot(said('Fatima')) - 8);
    expect(end(said('Chaudhry'))).toBeLessThanOrEqual(end(at('page-picture')));
    expect(at('page-photo').height).toBe(474 - 48 + 2 * 42);
    expect(at('page-picture').height).toBe(340);
  });

  it.each([
    ['a usual phone', { width: 390, height: 844 }, 30],
    ['a small phone', { width: 360, height: 640 }, 27],
  ])(
    'has a long double name with a long place whole, on two lines, on %s',
    async (_, phone, size) => {
      const { at, said } = await lay(
        { name: 'Muhammad-Abdullah Chaudhry', area: 'DHA Phase 5' },
        phone,
      );
      const [first, last] = [said('Muhammad-\u200bAbdullah'), said('Chaudhry')];
      expect(sizeOf(last)).toBe(size);
      // Each word is on a line of its own, the double name not broken at its hyphen, and the tick beside the last.
      expect(first.height).toBe(size + 6);
      expect(last.y).toBe(foot(first));
      expect(end(first)).toBeLessThanOrEqual(end(at('page-picture')));
      expect(at('page-tick').x).toBeLessThan(end(last));
      expect(at('page-tick').y).toBeLessThan(foot(last));
      // What was reckoned before it was laid out is what it is.
      const fit = fitBigPrint('Muhammad-Abdullah Chaudhry', true, {
        ...phone,
        scale: 1,
        top: 0,
        bottom: 0,
      });
      const under = said('Since Jun 2026').y > said('DHA Phase 5, Lahore').y;
      expect(at('page-photo').height).toBe(fit.paper + (under ? 24 : 0));
    },
  );

  it('puts the date under the words of a place that is too long for both', async () => {
    const area = 'Model Town Extension';
    const { at, said } = await lay({ name: 'Omar Farooq', area });
    const place = said(`${area}, Lahore`);
    const date = said('Since Jun 2026');
    expect(date.y).toBe(foot(place));
    expect(date.x + Number(styleOf(date).paddingLeft)).toBe(place.x);
    expect(at('page-photo').height).toBe(474 + 24);
  });

  it('does the same with large text on a narrow phone, and nothing leaves the print', async () => {
    const { at, said } = await lay({ name: 'Omar Farooq' }, { width: 360, fontScale: 2 });
    expect(said('Since Jun 2026').y).toBeGreaterThan(said('Gulberg, Lahore').y);
    // About twice as large: as large as leaves room for the tick beside the last word.
    expect(at('page-tick').y).toBeLessThan(foot(said('Farooq')));
    for (const box of [said('Farooq'), said('Gulberg, Lahore'), said('Since Jun 2026')])
      expect(end(box)).toBeLessThanOrEqual(end(at('page-picture')) + 0.5);
  });

  it('starts with the city without an area, and leaves the tick out where there is none', async () => {
    const { said } = await lay({ name: 'Hira Javed', area: null, tick: false });
    expect(said('Lahore')).toBeDefined();
    expect(screen.queryByTestId('page-tick')).toBeNull();
    expect(said('Hira Javed').node.props.accessibilityLabel).toBe('Hira Javed');
  });

  it('has only the name on a private page', async () => {
    const { at } = await lay({ name: 'Hira Javed', tick: false, private: true });
    expect(screen.queryByTestId('page-where')).toBeNull();
    expect(at('page-photo').height).toBe(440);
  });
});

describe('what is read out of it', () => {
  it('is the picture, the name, the tick, and the place with the date: never the pin', async () => {
    await open({ name: 'Omar Farooq' });
    for (const label of [
      'Profile picture, placeholder',
      'Omar Farooq',
      'Scanned at a café',
      'Gulberg, Lahore, since June 2026',
    ])
      expect(screen.getAllByLabelText(label)).toHaveLength(1);
    expect(screen.queryByTestId('page-pin')).toBeNull();
    const pin = screen.getByTestId('page-pin', { includeHiddenElements: true });
    expect(pin.props.pointerEvents).toBe('none');
  });
});

describe('how it is drawn', () => {
  it('has its frame in a bitmap, for smooth edges, and the photo under it as it is: sharp', async () => {
    const { at } = await lay({ name: 'Omar Farooq' });
    const inBitmap = (view: ReturnType<typeof screen.getByTestId> | null): boolean =>
      view !== null &&
      (Boolean(view.props.renderToHardwareTextureAndroid) || inBitmap(view.parent));
    const picture = screen.getByLabelText('Profile picture, placeholder');
    expect(inBitmap(picture)).toBe(false);
    expect(inBitmap(screen.getByText('Farooq', { includeHiddenElements: true }))).toBe(false);
    // Its own edges, which would run in steps, are under the white.
    const hole = at('page-picture');
    expect(StyleSheet.flatten(picture.props.style)).toMatchObject({
      top: hole.y - at('page-photo').y - 1,
      left: hole.x - at('page-photo').x - 1,
      width: hole.width + 2,
      height: hole.height + 2,
    });
  });
});

it('keeps the top of a photo that is higher than the frame, so that a head stays whole', async () => {
  await lay({ name: 'Omar Farooq', photo: 'https://example.test/upright.jpg' });
  const { contentFit, contentPosition } = screen.getByTestId('photo-picture', {
    includeHiddenElements: true,
  }).props;
  // Across, and in a frame of the photo's own shape, nothing moves.
  expect(contentFit).toBe('cover');
  expect(contentPosition).toBe('top center');
});

describe('its colours', () => {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const part = parseInt(hex.slice(i, i + 2), 16) / 255;
      return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  it('are dark enough to read on the paper', () => {
    for (const ink of [colors.ink, colors.inkMuted])
      expect((light(colors.text) + 0.05) / (light(ink) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });

  it('are on this print and nowhere else: the red of the pin says nothing', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? files(path) : [path];
      });
    const src = join(__dirname, '../src');
    const using = (what: RegExp) =>
      files(src)
        .filter((file) => !/[\\/](theme|gallery)[\\/]/.test(file))
        .filter((file) => what.test(readFileSync(file, 'utf8')))
        .map((file) => file.split(/[\\/]/).at(-1));
    expect(using(/\bpushPin\b/)).toEqual(['PushPin.tsx']);
    expect(using(/\binkMuted\b|colors\.ink\b|'ink'/)).toEqual(['BigPrint.tsx']);
    expect(Object.values(colors)).not.toContain(pushPin.red);
  });
});
