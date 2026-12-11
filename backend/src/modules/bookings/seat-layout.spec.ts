import { isSeatOf, seatLabels } from './seat-layout';

describe('seat layout (FLT-28)', () => {
  it('lays seats out in rows of A-F up to the capacity', () => {
    expect(seatLabels(8)).toEqual([
      '1A',
      '1B',
      '1C',
      '1D',
      '1E',
      '1F',
      '2A',
      '2B',
    ]);
    expect(seatLabels(0)).toEqual([]);
    expect(seatLabels(180).at(-1)).toBe('30F');
  });

  it('knows which labels exist, in any case', () => {
    expect(isSeatOf(8, '2b')).toBe(true);
    expect(isSeatOf(8, '2C')).toBe(false);
    expect(isSeatOf(8, '9A')).toBe(false);
  });
});
