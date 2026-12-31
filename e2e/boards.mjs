// The boards of the preview page, for the scripts that take their pictures (small-screens.mjs on
// Android, run-ios.mjs on the iPhone simulator).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app', 'src', 'data', 'sim', 'boards');

/**
 * The boards asked for, by their full label, or all of them. "8.7" is that board, "8." the whole of
 * page 8, and "/profile" a link. `one`: only the first of each number, as most of the others differ
 * by a line.
 */
export function boards(wanted, one) {
  const labels = fs
    .readdirSync(DIR)
    .flatMap((file) => [
      ...fs.readFileSync(path.join(DIR, file), 'utf8').matchAll(/(['"])((?:\d{1,2}\.\d{1,2}|[A-Z]\d{1,2}) .{2,80}?)\1/g),
    ])
    .map((match) => match[2]);
  const number = (label) => label.split(' ')[0];
  const all = [...new Set(labels)].filter(
    (label, i, list) => !one || list.findIndex((other) => number(other) === number(label)) === i,
  );
  if (!wanted.length) return all;
  return wanted.flatMap((want) =>
    want.startsWith('/')
      ? [want]
      : all.filter((label) => (want.endsWith('.') ? label : `${number(label)} `).startsWith(want.endsWith('.') ? want : `${want} `)),
  );
}

/** A board's name as a file name, and the app's link that opens it. */
export const boardFile = (label) => label.replace(/[^\w.]+/g, '-').slice(0, 60);
export const boardLink = (label) =>
  label.startsWith('/') ? label : `/preview?board=${encodeURIComponent(label)}`;
