import { parseTrustProxy } from './trust-proxy';

describe('parseTrustProxy (ADR-0007)', () => {
  it.each([
    ['0', 0],
    ['1', 1],
    [' 2 ', 2],
    [3, 3],
    ['loopback', 'loopback'],
    ['LOOPBACK', 'LOOPBACK'],
    ['10.0.0.5', '10.0.0.5'],
    ['10.0.0.0/8', '10.0.0.0/8'],
    ['loopback, 10.0.0.0/8 ,fd00::/8', 'loopback,10.0.0.0/8,fd00::/8'],
    ['::1', '::1'],
  ])('accepts %j as %j', (raw, expected) => {
    expect(parseTrustProxy(raw)).toBe(expected);
  });

  it.each([
    [''],
    ['  '],
    ['-1'],
    [1.5],
    [-1],
    ['yes'],
    ['10.0.0.0/33'],
    ['fd00::/129'],
    ['10.0.0.0/x'],
    ['10.0.0.0/8/8'],
    ['loopback,'],
    ['loopback,bogus'],
    [undefined],
    [null],
  ])('refuses %j', (raw) => {
    expect(parseTrustProxy(raw)).toBeNull();
  });
});
