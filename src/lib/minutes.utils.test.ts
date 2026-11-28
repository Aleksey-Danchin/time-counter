import { formatMinutes, parseMinutes, parseMinutesTerm } from './minutes.utils';

describe('parseMinutesTerm', () => {
  it.each([
    ['1:30', 90],
    ['0:45', 45],
    ['10:05', 605],
    [' 2:00 ', 120],
    ['1:5', 65],
  ])('parses clock format %s as %i minutes', (input, expected) => {
    expect(parseMinutesTerm(input)).toBe(expected);
  });

  it.each([
    ['90', 90],
    ['0', 0],
    [' 15 ', 15],
  ])('parses bare number %s as minutes', (input, expected) => {
    expect(parseMinutesTerm(input)).toBe(expected);
  });

  it.each([
    ['90 мин', 90],
    ['90мин', 90],
    ['45 мин.', 45],
    ['0 мин', 0],
    ['90 МИН', 90],
    ['95 минут', 95],
    ['1 минута', 1],
    ['2 минуты', 2],
  ])('parses minutes format %s as %i minutes', (input, expected) => {
    expect(parseMinutesTerm(input)).toBe(expected);
  });

  it.each([
    ['1 ч 30 мин', 90],
    ['2 ч', 120],
    ['1 ч 5 мин', 65],
    ['1 час', 60],
    ['2 часа', 120],
    ['5 часов', 300],
    ['1час', 60],
    ['1 час 15 минут', 75],
  ])('parses hours format %s as %i minutes', (input, expected) => {
    expect(parseMinutesTerm(input)).toBe(expected);
  });
});

describe('parseMinutes', () => {
  it('parses a single term', () => {
    expect(parseMinutes('95 минут')).toBe(95);
    expect(parseMinutes('90')).toBe(90);
  });

  it.each([
    ['10 - 5', 5],
    ['10-5', 5],
    ['1 час - 15 мин', 45],
    ['1час - 15мин', 45],
    ['1:30 + 15', 105],
    ['90 + 30 - 10', 110],
    ['2 часа - 1 час - 15 минут', 45],
  ])('evaluates expression %s as %i minutes', (input, expected) => {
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
    ['10 - 20'],
    ['-5'],
    ['+10'],
    ['1 час +'],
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
