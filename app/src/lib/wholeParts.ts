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
