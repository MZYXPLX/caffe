import { wholeParts } from '../src/lib/wholeParts';

/** A space where the line may break is a space; one where it may not is shown as "_". */
const shown = (line: string, most: number) => wholeParts(line, most).replaceAll('\u00a0', '_');

describe('a line of parts', () => {
  it('breaks between two parts, never inside one', () => {
    expect(shown('14 of 20 going · open to all', 22)).toBe('14_of_20_going · open_to_all');
    expect(shown('Hosted by Zara and Bilal · 86 members', 40)).toBe(
      'Hosted_by_Zara_and_Bilal · 86_members',
    );
    expect(shown('Sun 10 Jan, 4 to 6\u00a0pm · Fernhouse', 22)).toBe(
      'Sun_10_Jan, 4_to_6_pm · Fernhouse',
    );
  });

  it('breaks a part that is longer than its place, but not right after a number', () => {
    expect(shown('3 people want to join', 15)).toBe('3_people want to join');
    expect(shown('Accepted · 13 of 120 going', 9)).toBe('Accepted · 13_of 120_going');
  });

  it('leaves a single word and an empty line alone', () => {
    expect(shown('Waitlist', 22)).toBe('Waitlist');
    expect(shown('', 22)).toBe('');
  });
});
