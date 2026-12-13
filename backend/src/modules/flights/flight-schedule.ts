import { DateTime } from 'luxon';
import type { Airport } from '../../common/contracts';
import {
  ValidationFailedException,
  type FieldError,
} from '../../common/errors/app.exception';
import { InvalidInputError } from '../../common/errors/invalid-input.error';
import { localToUtc, utcToLocalIso } from '../../common/utils/dates';

/**
 * Pure schedule rules shared by creating and editing a flight (FLT-03, FLT-05, ADR-0004).
 * Moderators type local wall-clock times; they are stored as UTC using each airport's IANA zone.
 */

/** A validated schedule: both airports and the UTC instants of departure and arrival. */
export interface ResolvedSchedule {
  from: Airport;
  to: Airport;
  departureUtc: Date;
  arrivalUtc: Date;
}

/** What `resolveSchedule` validates; the airports are already looked up (null = unknown). */
export interface ScheduleInput {
  fromCode: string;
  toCode: string;
  from: Airport | null | undefined;
  to: Airport | null | undefined;
  departureLocal: string;
  arrivalLocal: string;
}

/**
 * Local wall time to UTC at the airport. Non-existent (DST gap) or repeated (DST overlap) times are
 * rejected by `localToUtc` and reported as a field error (ADR-0004); anything else is rethrown.
 */
export function convert(
  local: string,
  airport: Airport,
  field: string,
  errors: FieldError[],
): Date | null {
  try {
    return localToUtc(local, airport.timeZone);
  } catch (e) {
    if (!(e instanceof InvalidInputError)) throw e;
    errors.push({ field, message: `${e.message} (${airport.iataCode})` });
    return null;
  }
}

/** "YYYY-MM-DDTHH:mm" at that airport, the format moderators type (FLT-03). */
export function wallClock(instant: Date, zone: string): string {
  return utcToLocalIso(instant, zone).slice(0, 16);
}

/** The local calendar date at the departure airport; backs the one-flight-number-per-day rule. */
export function localDateAt(instant: Date, zone: string): string {
  return DateTime.fromJSDate(instant, { zone }).toISODate() as string;
}

/** FLT-02/FLT-03: both airports seeded and different. */
function airportErrors(input: ScheduleInput): FieldError[] {
  const errors: FieldError[] = [];
  if (!input.from)
    errors.push({
      field: 'from',
      message: `Unknown airport "${input.fromCode}" (see GET /api/airports)`,
    });
  if (!input.to)
    errors.push({
      field: 'to',
      message: `Unknown airport "${input.toCode}" (see GET /api/airports)`,
    });
  if (input.fromCode === input.toCode)
    errors.push({
      field: 'to',
      message: 'Departure and arrival airports must differ',
    });
  return errors;
}

/** Future departure and arrival after departure (compared in UTC). */
function orderErrors(
  departureUtc: Date | null,
  arrivalUtc: Date | null,
  now: Date,
): FieldError[] {
  const errors: FieldError[] = [];
  if (departureUtc && departureUtc <= now)
    errors.push({
      field: 'departureLocal',
      message: 'Departure must be in the future',
    });
  if (departureUtc && arrivalUtc && arrivalUtc <= departureUtc)
    errors.push({
      field: 'arrivalLocal',
      message: 'Arrival must be after departure (compared in UTC)',
    });
  return errors;
}

/**
 * Runs every FLT-03 check at once so all problems come back together (GEN-02): seeded and different
 * airports, real local times (DST gap/overlap rejected), future departure, arrival after departure.
 * Throws ValidationFailedException, otherwise returns the UTC schedule.
 */
export function resolveSchedule(
  input: ScheduleInput,
  now: Date,
): ResolvedSchedule {
  const errors = airportErrors(input);
  const { from, to } = input;
  const departureUtc = from
    ? convert(input.departureLocal, from, 'departureLocal', errors)
    : null;
  const arrivalUtc = to
    ? convert(input.arrivalLocal, to, 'arrivalLocal', errors)
    : null;
  errors.push(...orderErrors(departureUtc, arrivalUtc, now));
  if (errors.length || !from || !to || !departureUtc || !arrivalUtc) {
    throw new ValidationFailedException(errors);
  }
  return { from, to, departureUtc, arrivalUtc };
}
