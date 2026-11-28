import { formatMinutes, parseMinutes } from './minutes';

describe('parseMinutes', () => {
  it.each([
    ['1:30', 90],
    ['0:45', 45],
    ['10:05', 605],
    [' 2:00 ', 120],
    ['1:5', 65],
  ])('parses clock format %s as %i minutes', (input, expected) => {
    expect(parseMinutes(input)).toBe(expected);
  });

  it.each([
    ['90 мин', 90],
    ['90мин', 90],
    ['45 мин.', 45],
    ['0 мин', 0],
    ['90 МИН', 90],
  ])('parses minutes format %s as %i minutes', (input, expected) => {
    expect(parseMinutes(input)).toBe(expected);
  });

  it.each([
    ['1 ч 30 мин', 90],
    ['2 ч', 120],
    ['1 ч 5 мин', 65],
  ])('parses hours-and-minutes format %s as %i minutes', (input, expected) => {
    expect(parseMinutes(input)).toBe(expected);
  });

  it('parses zero clock value as 0 (validation of > 0 is done by the caller)', () => {
    expect(parseMinutes('0:00')).toBe(0);
  });

  it.each([
    [''],
    ['   '],
    ['1:75'],
    ['1:60'],
    ['abc'],
    ['-1:30'],
    ['1,5'],
    ['1.5 ч'],
    ['90'],
    ['1 час'],
  ])('returns null for invalid input %j', (input) => {
    expect(parseMinutes(input)).toBeNull();
  });
});

describe('formatMinutes', () => {
  it.each([
    [0, '0 мин'],
    [45, '45 мин'],
    [60, '1 ч'],
    [90, '1 ч 30 мин'],
    [605, '10 ч 5 мин'],
  ])('formats %i as %s', (input, expected) => {
    expect(formatMinutes(input)).toBe(expected);
  });

  it('round-trips through parseMinutes', () => {
    for (const total of [0, 1, 59, 60, 61, 90, 1439]) {
      expect(parseMinutes(formatMinutes(total))).toBe(total);
    }
  });

  it.each([[-1], [1.5], [Number.NaN]])('throws for invalid value %p', (value) => {
    expect(() => formatMinutes(value)).toThrow(RangeError);
  });
});
