import { initials } from './initials';

describe('initials', () => {
  it.each([
    ['Ada Lovelace', 'AL'],
    ['ada', 'A'],
    ['  grace   brewster  hopper ', 'GH'],
    ['山田 太郎', '山太'],
    // "𠮷" is outside the Basic Multilingual Plane: two UTF-16 units, one character.
    ['𠮷田 太郎', '𠮷太'],
    ['', ''],
  ])('"%s" gives "%s"', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
