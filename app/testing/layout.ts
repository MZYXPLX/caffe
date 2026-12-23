// Where a rendered screen's boxes land, worked out by the same layout engine the phone uses (Yoga)
// and the widths in the app's own font files. Jest only knows which boxes there are; this gives them
// their place and size, so a test can say that one drawing lands where another did.
import { readFileSync } from 'fs';
import { join } from 'path';

import { StyleSheet } from 'react-native';
import Yoga, {
  Align,
  Direction,
  Display,
  Edge,
  FlexDirection,
  Gutter,
  Justify,
  MeasureMode,
  Overflow,
  PositionType,
  Wrap,
  type Node as YogaNode,
} from 'yoga-layout/sync';

import { lineStyle } from '../src/components/outlines/parts';

export type Json = {
  type: string;
  props: Record<string, unknown>;
  children: (Json | string)[] | null;
};
type Style = Record<string, unknown>;
export type Phone = {
  width: number;
  height: number;
  fontScale: number;
  /** Every text on one line, so that how long the words happen to be changes no height. */
  oneLine?: boolean;
};
/** A box, in points from the top left of the page. */
export type Box = {
  node: Json;
  style: Style;
  /** The place in the list of the box around it, or -1. */
  parent: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

const FONTS = join(__dirname, '../node_modules/@expo-google-fonts');
const FILES: Record<string, string> = {
  Lora_500Medium: 'lora/500Medium/Lora_500Medium.ttf',
  AtkinsonHyperlegibleNext_400Regular:
    'atkinson-hyperlegible-next/400Regular/AtkinsonHyperlegibleNext_400Regular.ttf',
  AtkinsonHyperlegibleNext_600SemiBold:
    'atkinson-hyperlegible-next/600SemiBold/AtkinsonHyperlegibleNext_600SemiBold.ttf',
};

/** The width of each letter, as a part of the font size. */
function readFont(file: string): (char: string) => number {
  const font = readFileSync(join(FONTS, file));
  const table = (tag: string) => {
    for (let i = 0; i < font.readUInt16BE(4); i++) {
      const at = 12 + i * 16;
      if (font.toString('latin1', at, at + 4) === tag) return font.readUInt32BE(at + 8);
    }
    throw new Error(`${file} has no ${tag} table`);
  };
  const em = font.readUInt16BE(table('head') + 18);
  const measured = font.readUInt16BE(table('hhea') + 34);
  const widths = table('hmtx');
  const cmap = table('cmap');
  let map = 0;
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i++) {
    const at = cmap + font.readUInt32BE(cmap + 4 + i * 8 + 4);
    if (font.readUInt16BE(at) === 4) map = at;
  }
  if (!map) throw new Error(`${file} has no letter map this can read`);
  const segments = font.readUInt16BE(map + 6) / 2;
  const glyph = (code: number) => {
    for (let i = 0; i < segments; i++) {
      if (font.readUInt16BE(map + 14 + i * 2) < code) continue;
      const start = font.readUInt16BE(map + 16 + (segments + i) * 2);
      if (start > code) return 0;
      const delta = font.readUInt16BE(map + 16 + (2 * segments + i) * 2);
      const offsetAt = map + 16 + (3 * segments + i) * 2;
      const offset = font.readUInt16BE(offsetAt);
      if (offset === 0) return (code + delta) % 65536;
      const id = font.readUInt16BE(offsetAt + offset + (code - start) * 2);
      return id === 0 ? 0 : (id + delta) % 65536;
    }
    return 0;
  };
  const seen = new Map<string, number>();
  return (char) => {
    let width = seen.get(char);
    if (width === undefined) {
      const id = Math.min(glyph(char.codePointAt(0)!), measured - 1);
      width = font.readUInt16BE(widths + id * 4) / em;
      seen.set(char, width);
    }
    return width;
  };
}

const fonts = new Map<string, (char: string) => number>();
function fontOf(family: unknown) {
  const name = typeof family === 'string' && FILES[family] ? family : Object.keys(FILES)[1]!;
  if (!fonts.has(name)) fonts.set(name, readFont(FILES[name]!));
  return fonts.get(name)!;
}

/** Text set in lines of at most `room`, broken at spaces. */
function setText(text: string, style: Style, scale: number, room: number, most: number) {
  const size = ((style.fontSize as number) ?? 14) * scale;
  const line = ((style.lineHeight as number) ?? (size * 1.2) / scale) * scale;
  const letter = fontOf(style.fontFamily);
  const wide = (word: string) => [...word].reduce((sum, char) => sum + letter(char) * size, 0);
  const space = wide(' ');
  let lines = 0;
  let widest = 0;
  if (most === 1) return { width: Math.min(Math.ceil(wide(text)), room), height: line };
  for (const part of text.split('\n')) {
    let at = 0;
    lines++;
    for (const word of part.split(' ')) {
      const width = wide(word);
      if (at > 0 && at + space + width > room + 0.01) {
        widest = Math.max(widest, at);
        lines++;
        at = width;
      } else at += (at > 0 ? space : 0) + width;
    }
    widest = Math.max(widest, at);
  }
  return { width: Math.min(Math.ceil(widest), room), height: Math.min(lines, most) * line };
}

const ALIGN: Record<string, Align> = {
  auto: Align.Auto,
  'flex-start': Align.FlexStart,
  'flex-end': Align.FlexEnd,
  center: Align.Center,
  stretch: Align.Stretch,
  baseline: Align.Baseline,
  'space-between': Align.SpaceBetween,
  'space-around': Align.SpaceAround,
};
const JUSTIFY: Record<string, Justify> = {
  'flex-start': Justify.FlexStart,
  'flex-end': Justify.FlexEnd,
  center: Justify.Center,
  'space-between': Justify.SpaceBetween,
  'space-around': Justify.SpaceAround,
  'space-evenly': Justify.SpaceEvenly,
};
const DIRECTION: Record<string, FlexDirection> = {
  row: FlexDirection.Row,
  column: FlexDirection.Column,
  'row-reverse': FlexDirection.RowReverse,
  'column-reverse': FlexDirection.ColumnReverse,
};
const EDGES: [string, Edge][] = [
  ['', Edge.All],
  ['Vertical', Edge.Vertical],
  ['Horizontal', Edge.Horizontal],
  ['Top', Edge.Top],
  ['Bottom', Edge.Bottom],
  ['Left', Edge.Left],
  ['Right', Edge.Right],
  ['Start', Edge.Start],
  ['End', Edge.End],
];
type Size = number | `${number}%` | 'auto';

function dress(node: YogaNode, style: Style) {
  const num = (key: string, set: (value: number) => void) => {
    if (typeof style[key] === 'number') set(style[key] as number);
  };
  const size = (key: string, set: (value: never) => void) => {
    if (style[key] !== undefined && style[key] !== null) set(style[key] as never);
  };
  size('width', (v: Size) => node.setWidth(v));
  size('height', (v: Size) => node.setHeight(v));
  size('minWidth', (v: number) => node.setMinWidth(v));
  size('minHeight', (v: number) => node.setMinHeight(v));
  size('maxWidth', (v: number) => node.setMaxWidth(v));
  size('maxHeight', (v: number) => node.setMaxHeight(v));
  num('flex', (v) => node.setFlex(v));
  num('flexGrow', (v) => node.setFlexGrow(v));
  num('flexShrink', (v) => node.setFlexShrink(v));
  size('flexBasis', (v: Size) => node.setFlexBasis(v));
  num('aspectRatio', (v) => node.setAspectRatio(v));
  num('gap', (v) => node.setGap(Gutter.All, v));
  num('rowGap', (v) => node.setGap(Gutter.Row, v));
  num('columnGap', (v) => node.setGap(Gutter.Column, v));
  if (style.flexDirection) node.setFlexDirection(DIRECTION[style.flexDirection as string]!);
  if (style.flexWrap === 'wrap') node.setFlexWrap(Wrap.Wrap);
  if (style.alignItems) node.setAlignItems(ALIGN[style.alignItems as string]!);
  if (style.alignSelf) node.setAlignSelf(ALIGN[style.alignSelf as string]!);
  if (style.alignContent) node.setAlignContent(ALIGN[style.alignContent as string]!);
  if (style.justifyContent) node.setJustifyContent(JUSTIFY[style.justifyContent as string]!);
  if (style.position === 'absolute') node.setPositionType(PositionType.Absolute);
  if (style.display === 'none') node.setDisplay(Display.None);
  if (style.overflow === 'hidden') node.setOverflow(Overflow.Hidden);
  if (style.overflow === 'scroll') node.setOverflow(Overflow.Scroll);
  for (const [name, edge] of EDGES) {
    size(`padding${name}`, (v: number) => node.setPadding(edge, v));
    size(`margin${name}`, (v: Size) => node.setMargin(edge, v));
    num(name ? `border${name}Width` : 'borderWidth', (v) => node.setBorder(edge, v));
  }
  const places: [string, Edge][] = [
    ['inset', Edge.All],
    ['top', Edge.Top],
    ['bottom', Edge.Bottom],
    ['left', Edge.Left],
    ['right', Edge.Right],
  ];
  for (const [name, edge] of places) size(name, (v: number) => node.setPosition(edge, v));
}

const words = (json: Json | string): string =>
  typeof json === 'string' ? json : (json.children ?? []).map(words).join('');

const styleOf = (value: unknown): Style => (StyleSheet.flatten(value as never) ?? {}) as Style;

/** What is laid out inside: a part that is `display: contents`, as a gesture's is, is not there. */
const partsOf = (one: Json): Json[] =>
  (one.children ?? []).flatMap((child) => {
    if (typeof child === 'string') return [];
    return styleOf(child.props.style).display === 'contents' ? partsOf(child) : [child];
  });

const liesOver = (part: Json) => styleOf(part.props.style).position === 'absolute';

/**
 * The room a gap puts before a part, as a margin. This Yoga is older than the phone's, and leaves a
 * gap beside a part that lies over the rest, where the phone leaves none.
 */
function gapBefore(part: Json, row: boolean, gap: number): Style {
  const style = styleOf(part.props.style);
  const [side, axis] = row ? ['marginLeft', 'marginHorizontal'] : ['marginTop', 'marginVertical'];
  const own = style[side!] ?? style[axis!] ?? style.margin ?? 0;
  return typeof own === 'number' ? { [side!]: own + gap } : {};
}

/** Lays `json` out as a page as large as the phone, and lists its boxes from the outside in. */
export function layOut(json: Json, phone: Phone): Box[] {
  const drawn: { node: YogaNode; json: Json; style: Style; parent: number }[] = [];

  const build = (one: Json, parent: number, extra: Style = {}): YogaNode => {
    const node = Yoga.Node.create();
    const props = one.props;
    const scrolls = one.type === 'RCTScrollView';
    const style: Style = {
      ...(scrolls
        ? {
            flexGrow: 1,
            flexShrink: 1,
            flexDirection: props.horizontal ? 'row' : 'column',
            overflow: 'scroll',
          }
        : {}),
      ...styleOf(props.style),
      ...extra,
    };
    if (phone.oneLine && wears(props.style, lineStyle)) {
      style.height = (style.height as number) / (one.children ?? []).length;
    }
    const parts = partsOf(one);
    const row = style.flexDirection === 'row';
    const gap = Number((row ? style.columnGap : style.rowGap) ?? style.gap ?? 0);
    const asMargin = gap > 0 && style.flexWrap !== 'wrap' && parts.some(liesOver);
    dress(node, asMargin ? { ...style, gap: 0, rowGap: 0, columnGap: 0 } : style);
    const me = drawn.push({ node, json: one, style, parent }) - 1;

    if (one.type === 'Text' || one.type === 'TextInput') {
      const most = (props.maxFontSizeMultiplier as number | undefined) || Infinity;
      const scale = props.allowFontScaling === false ? 1 : Math.min(phone.fontScale, most);
      const text =
        one.type === 'Text' ? words(one) : String(props.value || props.placeholder || ' ');
      const lines = phone.oneLine ? 1 : (props.numberOfLines as number | undefined) || Infinity;
      node.setMeasureFunc((width, mode) =>
        setText(text, style, scale, mode === MeasureMode.Undefined ? Infinity : width, lines),
      );
      return node;
    }
    const inner: Style = scrolls
      ? {
          ...(props.horizontal ? { flexDirection: 'row' } : {}),
          ...styleOf(props.contentContainerStyle),
        }
      : {};
    let before = 0;
    parts.forEach((child, i, all) => {
      // What is inside a drawing (an icon, the map) has no place of its own.
      if (/^(RNSVG|Skia|Canvas)/.test(one.type)) return;
      if (scrolls && i === all.length - 1) {
        // The content of a scroll view is the box its `contentContainerStyle` dresses.
        const style = [props.contentContainerStyle, child.props.style];
        child = { ...child, props: { ...child.props, style } };
        node.insertChild(build(child, me, inner), node.getChildCount());
        return;
      }
      const spaced = asMargin && !liesOver(child) && before++ > 0;
      const extra = spaced ? gapBefore(child, row, gap) : {};
      node.insertChild(build(child, me, extra), node.getChildCount());
    });
    return node;
  };

  const root = build(json, -1, { width: phone.width, height: phone.height });
  root.calculateLayout(phone.width, phone.height, Direction.LTR);
  const boxes: Box[] = [];
  for (const { node, json: one, style, parent } of drawn) {
    const from = parent < 0 ? { x: 0, y: 0 } : boxes[parent]!;
    boxes.push({
      node: one,
      style,
      parent,
      x: from.x + node.getComputedLeft(),
      y: from.y + node.getComputedTop(),
      width: node.getComputedWidth(),
      height: node.getComputedHeight(),
    });
  }
  root.freeRecursive();
  return boxes;
}

/** Whether what a part wears has this style of the app in it. */
export const wears = (value: unknown, style: object): boolean =>
  value === style || (Array.isArray(value) && value.some((one) => wears(one, style)));

/** The first part of the tree with this test id. */
export function find(json: Json | string | null, testID: string): Json | null {
  if (!json || typeof json === 'string') return null;
  if (json.props.testID === testID) return json;
  for (const child of json.children ?? []) {
    const found = find(child, testID);
    if (found) return found;
  }
  return null;
}
