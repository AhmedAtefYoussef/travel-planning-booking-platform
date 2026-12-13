import { describe, expect, it } from 'vitest';
import { seatRows, seatState, seatablePassengers } from './seats';
import type { SeatMap } from './types';

const MAP: SeatMap = {
  segmentIndex: 0,
  cabinClass: 'ECONOMY',
  totalSeats: 8,
  available: ['1A'],
  taken: ['1B'],
  mine: [
    { passengerIndex: 0, seat: '1C' },
    { passengerIndex: 1, seat: '1D' },
  ],
};

/** FLT-28 seat model. */
describe('seat model (FLT-28)', () => {
  it('lays seats out in rows of A-F, the last row may be short', () => {
    const rows = seatRows(8);
    expect(rows.map((r) => r.seats.length)).toEqual([6, 2]);
    expect(rows[1]?.seats.map((s) => s.label)).toEqual(['2A', '2B']);
  });

  it('tells free, taken, own and companion seats apart', () => {
    expect(seatState(MAP, '1A', 0)).toBe('free');
    expect(seatState(MAP, '1B', 0)).toBe('taken');
    expect(seatState(MAP, '1C', 0)).toBe('mine');
    expect(seatState(MAP, '1D', 0)).toBe('yours-elsewhere');
  });

  it('leaves infants without a seat but keeps their booking index', () => {
    const list = seatablePassengers([
      { type: 'ADULT' },
      { type: 'INFANT' },
      { type: 'CHILD' },
    ]);
    expect(list.map((x) => x.index)).toEqual([0, 2]);
  });
});
