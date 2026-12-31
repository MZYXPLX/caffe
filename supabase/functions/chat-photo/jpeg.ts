// Takes the hidden details out of a JPEG without touching the picture: a JPEG is a row of marked
// parts, and only the parts on the list below are copied. So what is not known is left out, and a new
// kind of note that a phone adds one day is left out too.
//
// Left out: Exif and XMP (where and when it was taken, the phone, a small copy of the picture), notes
// of editors, comments, and anything behind the end of the picture, where phones put a clip or a
// second picture. Kept: the picture, its colour profile, and which way up it is.

export type CleanPhoto = {
  bytes: Uint8Array;
  /** As it is shown, after turning. */
  width: number;
  height: number;
};

const END = 0xd9;
const SCAN = 0xda;

const startsWith = (part: Uint8Array, word: string) =>
  part.length >= word.length && [...word].every((letter, i) => part[i] === letter.charCodeAt(0));

/** The size of the picture is in this part: C0 to CF without three that are something else. */
const isFrame = (marker: number) =>
  marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

/** What the part becomes, or null to leave it out. */
function kept(marker: number, part: Uint8Array): Uint8Array | null {
  // The picture itself: its tables, frames and scans.
  if (isFrame(marker) || [0xc4, 0xcc, 0xdb, 0xdc, 0xdd, SCAN].includes(marker)) return part;
  if (marker === 0xe0 && startsWith(part, 'JFIF\0') && part.length >= 14) {
    // Without the small copy that can be in it.
    const header = part.slice(0, 14);
    header[12] = 0;
    header[13] = 0;
    return header;
  }
  if (marker === 0xe2 && startsWith(part, 'ICC_PROFILE\0')) return part;
  // Says how the colours are stored. Without it some pictures turn green.
  if (marker === 0xee && startsWith(part, 'Adobe')) return part.slice(0, 12);
  return null;
}

/** Which way up it is, 1 to 8, from an Exif part. 1 when it does not say. */
function turnOf(exif: Uint8Array): number {
  const tiff = new DataView(exif.buffer, exif.byteOffset + 6, exif.length - 6);
  if (tiff.byteLength < 8) return 1;
  const order = tiff.getUint16(0);
  if (order !== 0x4949 && order !== 0x4d4d) return 1;
  const little = order === 0x4949;
  const list = tiff.getUint32(4, little);
  if (list + 2 > tiff.byteLength) return 1;
  const count = tiff.getUint16(list, little);
  for (let i = 0; i < count; i++) {
    const entry = list + 2 + i * 12;
    if (entry + 12 > tiff.byteLength) return 1;
    if (tiff.getUint16(entry, little) === 0x0112) {
      const turn = tiff.getUint16(entry + 8, little);
      return turn >= 1 && turn <= 8 ? turn : 1;
    }
  }
  return 1;
}

/** An Exif part with the turn and nothing else. */
const turnPart = (turn: number) =>
  Uint8Array.of(
    ...[0x45, 0x78, 0x69, 0x66, 0, 0], // Exif
    ...[0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8], // the numbers are big-endian, the list starts at 8
    ...[0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0], // one entry
    ...[0, 0, 0, 0], // no other list
  );

function marked(marker: number, part: Uint8Array): Uint8Array {
  const out = new Uint8Array(part.length + 4);
  out.set([0xff, marker, (part.length + 2) >> 8, (part.length + 2) & 0xff]);
  out.set(part, 4);
  return out;
}

/** The photo without its hidden details, or null when it is not a whole JPEG. */
export function cleanJpeg(input: Uint8Array): CleanPhoto | null {
  if (input[0] !== 0xff || input[1] !== 0xd8) return null;
  const parts: Uint8Array[] = [];
  let at = 2;
  let width = 0;
  let height = 0;
  let turn = 1;
  let scans = 0;
  let framed = false;

  for (;;) {
    if (input[at] !== 0xff) return null;
    // Any number of FF can stand before a marker.
    while (input[at] === 0xff) at++;
    const marker = input[at++];
    if (marker === END) break;
    if (marker === undefined || marker < 0xc0 || (marker >= 0xd0 && marker <= 0xd8)) return null;
    const size = (input[at] << 8) | input[at + 1];
    const end = at + size;
    if (!(size >= 2) || end > input.length) return null;
    const part = input.subarray(at + 2, end);
    at = end;

    if (isFrame(marker)) {
      // One frame: with more, the size below would be only the last one's.
      if (part.length < 5 || framed) return null;
      framed = true;
      height = (part[1] << 8) | part[2];
      width = (part[3] << 8) | part[4];
    }
    if (marker === 0xe1 && startsWith(part, 'Exif\0\0')) turn = turnOf(part);
    const keep = kept(marker, part);
    if (keep) parts.push(marked(marker, keep));

    if (marker === SCAN) {
      scans++;
      const from = at;
      // The data of a scan goes on to the next marker. FF 00 and FF D0 to D7 are part of the data.
      while (at < input.length) {
        if (input[at] === 0xff) {
          const next = input[at + 1];
          if (next !== 0x00 && !(next >= 0xd0 && next <= 0xd7)) break;
          at++;
        }
        at++;
      }
      parts.push(input.subarray(from, at));
    }
  }
  if (!scans || !width || !height) return null;

  const all = [
    Uint8Array.of(0xff, 0xd8),
    ...(turn > 1 ? [marked(0xe1, turnPart(turn))] : []),
    ...parts,
    Uint8Array.of(0xff, END),
  ];
  const bytes = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
  let to = 0;
  for (const part of all) {
    bytes.set(part, to);
    to += part.length;
  }
  return turn >= 5 ? { bytes, width: height, height: width } : { bytes, width, height };
}
