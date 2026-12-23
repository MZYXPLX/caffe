// How large Android draws a text size. Up to Android 13 every size is multiplied by the font scale.
// From Android 14 large sizes grow less than small ones, by these tables from Android's own
// FontScaleConverterFactory: at 200%, 16 is drawn at 28 and 20 at 34. A line height goes through the
// same table on its own, so it no longer keeps its share of the font size.
import { Platform } from 'react-native';

const SIZES = [8, 10, 12, 14, 18, 20, 24, 30, 100];
const DRAWN: readonly (readonly [scale: number, sizes: readonly number[]])[] = [
  [1, SIZES],
  [1.15, [9.2, 11.5, 13.8, 16.4, 19.8, 21.8, 25.2, 30, 100]],
  [1.3, [10.4, 13, 15.6, 18.8, 21.6, 23.6, 26.4, 30, 100]],
  [1.5, [12, 15, 18, 22, 24, 26, 28, 30, 100]],
  [1.8, [14.4, 18, 21.6, 24.4, 27.6, 30.8, 32.8, 34.8, 100]],
  [2, [16, 20, 24, 26, 30, 34, 36, 38, 100]],
];

/** Android's API level that brought the tables. */
const TABLES_FROM = 34;

/** The value at `x` on the line through the points; beyond the ends, in proportion. */
function along(x: number, from: readonly number[], to: readonly number[]): number {
  if (x <= from[0]!) return (x * to[0]!) / from[0]!;
  const i = from.findIndex((point) => point >= x);
  if (i < 0) return (x * to.at(-1)!) / from.at(-1)!;
  const share = (x - from[i - 1]!) / (from[i]! - from[i - 1]!);
  return to[i - 1]! + share * (to[i]! - to[i - 1]!);
}

/** The drawn sizes at this scale, between the two nearest tables. Null: every size grows alike. */
function tableFor(scale: number): readonly number[] | null {
  if (Platform.OS !== 'android' || !(Number(Platform.Version) >= TABLES_FROM)) return null;
  const next = DRAWN.findIndex(([at]) => at >= scale);
  if (scale <= 1 || next < 0) return null;
  const [low, lowSizes] = DRAWN[next - 1]!;
  const [high, highSizes] = DRAWN[next]!;
  const share = (scale - low) / (high - low);
  return lowSizes.map((size, i) => size + share * (highSizes[i]! - size));
}

/** What is drawn for this size, in dp. */
export function drawnSize(size: number, scale: number): number {
  const table = tableFor(scale);
  return table ? along(size, SIZES, table) : size * scale;
}

/** The size that is drawn at this many dp. */
export function sizeFor(drawn: number, scale: number): number {
  const table = tableFor(scale);
  return table ? along(drawn, table, SIZES) : drawn / scale;
}
