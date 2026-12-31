/**
 * A line of parts, "14 of 20 going · open to all". Too long for its place, it breaks between two parts. A
 * part of more than `most` letters has to break inside, but never right after a number.
 */
export const wholeParts = (line: string, most: number): string =>
  line
    .split(/( · |, )/)
    .map((part, i) =>
      i % 2
        ? part
        : part.length <= most
          ? part.replaceAll(' ', '\u00a0')
          : part.replace(/(\d) (?=\S)/g, '$1\u00a0'),
    )
    .join('');

/** Which dots of a line of parts, counted from its start, stand loose where it breaks: at the end of a line or at its start. */
export function looseDots(lines: readonly string[]): number[] {
  let count = 0;
  return lines.flatMap((line, i) => {
    const words = line.trim();
    const first = count;
    count += words.split('·').length - 1;
    const loose: number[] = [];
    if (i > 0 && words.startsWith('·')) loose.push(first);
    if (i < lines.length - 1 && words.endsWith('·') && !loose.includes(count - 1))
      loose.push(count - 1);
    return loose;
  });
}
