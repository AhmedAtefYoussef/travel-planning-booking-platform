import { describe, expect, it } from 'vitest';
import {
  calendarHref,
  guestsText,
  nightDescription,
  pageParam,
  parseReservationFilter,
  parseWindow,
  reservationsHref,
  shiftWindow,
} from './calendar';

const BASE = '/moderator/hotel/calendar';

describe('room calendar window (HTL-08)', () => {
  it('defaults to two weeks from today', () => {
    expect(parseWindow({}, '2028-03-01')).toEqual({
      from: '2028-03-01',
      to: '2028-03-15',
      days: 14,
      page: 1,
    });
  });

  it('reads the start, the length and the rooms page', () => {
    expect(
      parseWindow({ from: '2028-02-25', days: '7', page: '2' }, '2028-03-01'),
    ).toEqual({ from: '2028-02-25', to: '2028-03-03', days: 7, page: 2 });
  });

  it('falls back on a bad date, an unsupported length or a bad page', () => {
    expect(
      parseWindow({ from: '2028-02-30', days: '99', page: '0' }, '2028-03-01'),
    ).toEqual({ from: '2028-03-01', to: '2028-03-15', days: 14, page: 1 });
    expect(pageParam({ page: 'x' })).toBe(1);
  });

  it('never asks the API for more than 62 nights', () => {
    const w = parseWindow({ days: '30' }, '2028-12-20');
    expect(w.to).toBe('2029-01-19');
  });

  it('builds links and moves by one window, across month and year ends', () => {
    const w = parseWindow({ from: '2028-12-25', days: '7' }, '2028-12-01');
    expect(calendarHref(BASE, w)).toBe(`${BASE}?from=2028-12-25&days=7`);
    expect(calendarHref(BASE, w, 3)).toBe(
      `${BASE}?from=2028-12-25&days=7&page=3`,
    );
    expect(shiftWindow(w, 1)).toEqual({ from: '2029-01-01', days: 7 });
    expect(shiftWindow(w, -1)).toEqual({ from: '2028-12-18', days: 7 });
  });

  it('describes a night in words, with the reservation reference when booked', () => {
    expect(
      nightDescription({
        date: '2028-03-10',
        status: 'BOOKED',
        reference: 'HTL-7Q2K9',
      }),
    ).toBe('2028-03-10: Booked, reservation HTL-7Q2K9');
    expect(
      nightDescription({
        date: '2028-03-11',
        status: 'BLOCKED',
        reference: null,
      }),
    ).toBe('2028-03-11: Blocked');
  });
});

describe('reservations list (HTL-22)', () => {
  it('reads a known status filter and ignores anything else', () => {
    expect(parseReservationFilter({ status: 'confirmed' })).toBe('CONFIRMED');
    expect(parseReservationFilter({ status: 'EXPIRED' })).toBe('');
    expect(parseReservationFilter({})).toBe('');
  });

  it('builds filter and page links', () => {
    const base = '/moderator/hotel/reservations';
    expect(reservationsHref(base, '')).toBe(base);
    expect(reservationsHref(base, 'CANCELLED', 2)).toBe(
      `${base}?status=CANCELLED&page=2`,
    );
  });

  it('words the guests', () => {
    expect(guestsText(1, 0)).toBe('1 adult');
    expect(guestsText(2, 1)).toBe('2 adults, 1 child');
    expect(guestsText(2, 3)).toBe('2 adults, 3 children');
  });
});
