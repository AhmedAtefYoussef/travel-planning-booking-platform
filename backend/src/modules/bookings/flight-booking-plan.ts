/**
 * Pure validation and pricing for a flight booking request (the "plan" behind FLT-21 quotes and
 * FLT-22 holds). No I/O: the service loads the legs, these functions judge and price them.
 *
 * Requirements: FLT-19 (passenger details), FLT-21 (summary and price), FLT-12 b (passenger type must
 * hold on every flight), FLT-08 (extra bags), FLT-27 (the same pricing prices a flight change).
 */
import type { BookableCabin } from '../../common/contracts';
import type { FieldError } from '../../common/errors/app.exception';
import { InvalidInputError } from '../../common/errors/invalid-input.error';
import { multiplyMinor, sumMinor } from '../../common/utils/money';
import { partyErrors, priceParty } from '../flights';
import type {
  FlightBookingRequestDto,
  FlightQuoteDto,
  PassengerDto,
} from './dto/flight-booking.dto';
import { ageOn, passengerTypeOn } from './passenger-age';
import { PassengerType, TripType } from './schemas/flight-booking.schema';

/** Everything a quote or a hold needs, validated once. */
export interface Plan {
  quote: FlightQuoteDto;
  legs: BookableCabin[];
  seats: number;
}

/** No passenger is older than this on the travel date (catches typos such as 1900 for 1990). */
export const MAX_AGE = 120;

type PassengerInput = FlightBookingRequestDto['passengers'][number];

/** How many passengers of each fare class travel (infants sit on a lap and take no seat). */
interface PartyCounts {
  adults: number;
  children: number;
  infants: number;
}

const COUNT_KEY: Record<PassengerType, keyof PartyCounts> = {
  [PassengerType.Adult]: 'adults',
  [PassengerType.Child]: 'children',
  [PassengerType.Infant]: 'infants',
};

/**
 * Today's date where it is latest on Earth (UTC+14), YYYY-MM-DD: a baby born today anywhere is never
 * refused, while a date of birth still to come everywhere is.
 */
export function latestToday(now: Date): string {
  return new Date(now.getTime() + 14 * 3_600_000).toISOString().slice(0, 10);
}

/** A return flight must fly the way back and leave after the outbound lands. */
export function returnLegErrors(
  outbound: BookableCabin,
  inbound: BookableCabin | undefined,
): FieldError[] {
  if (!inbound) return [];
  const wrongWay = inbound.from !== outbound.to || inbound.to !== outbound.from;
  if (!wrongWay && inbound.departureUtc > outbound.arrivalUtc) return [];
  return [
    {
      field: 'return',
      message: `The return flight must fly ${outbound.to} -> ${outbound.from} and leave after the outbound flight lands`,
    },
  ];
}

/**
 * FLT-19: the date of birth must be plausible (not older than MAX_AGE, not in the future), and the
 * declared type must hold on every flight of the trip (FLT-12 b), because seats and fares are the same
 * for the whole booking. An unparseable date is reported as a field error, not thrown.
 */
export function ageErrors(
  p: PassengerInput,
  index: number,
  legs: readonly BookableCabin[],
  now: Date,
): FieldError[] {
  const field = `passengers[${index}].dateOfBirth`;
  try {
    if (ageOn(p.dateOfBirth, legs[0].departureLocalDate) > MAX_AGE) {
      return [
        {
          field,
          message: `A passenger cannot be older than ${MAX_AGE}; check the year of ${p.dateOfBirth}`,
        },
      ];
    }
    if (p.dateOfBirth > latestToday(now)) {
      return [
        {
          field,
          message: `A date of birth cannot be in the future (${p.dateOfBirth})`,
        },
      ];
    }
    return typeErrors(p, index, legs);
  } catch (e) {
    if (!(e instanceof InvalidInputError)) throw e;
    return [{ field, message: e.message }];
  }
}

/** FLT-12 b: the first flight on which the declared passenger type does not hold, if any. */
function typeErrors(
  p: PassengerInput,
  index: number,
  legs: readonly BookableCabin[],
): FieldError[] {
  for (const [legIndex, leg] of legs.entries()) {
    const actual = passengerTypeOn(p.dateOfBirth, leg.departureLocalDate);
    if (actual === p.type) continue;
    return [
      {
        field: `passengers[${index}].type`,
        message:
          legIndex === 0
            ? `A passenger born ${p.dateOfBirth} travels as ${actual} on ${leg.departureLocalDate}, not ${p.type}`
            : `This passenger is ${p.type} on the outbound flight but ${actual} on the return (${leg.departureLocalDate}); book the two flights separately`,
      },
    ];
  }
  return [];
}

/** FLT-08: the total weight of extra bags must be given exactly when there are extra bags. */
function bagWeightErrors(
  bags: number,
  weight: number | undefined,
  field: string,
): FieldError[] {
  if (bags === 0) {
    return weight === undefined
      ? []
      : [
          {
            field,
            message: 'Give extraBagsWeightKg only together with extraBags',
          },
        ];
  }
  if (weight === undefined) {
    return [
      { field, message: 'Give the total weight in kg of the extra bags' },
    ];
  }
  if (weight < bags) {
    return [
      {
        field,
        message: `${bags} extra bag(s) weigh at least ${bags} kg in total`,
      },
    ];
  }
  return [];
}

/** FLT-08: per flight, the extra-bag count and total weight limits; stops at the first flight that fails. */
function bagLimitErrors(
  p: PassengerInput,
  index: number,
  legs: readonly BookableCabin[],
): FieldError[] {
  const bags = p.extraBags ?? 0;
  const weight = p.extraBagsWeightKg;
  for (const leg of legs) {
    const max = leg.extraBaggage?.maxExtraBagsPerPassenger ?? 0;
    if (bags > max) {
      return [
        {
          field: `passengers[${index}].extraBags`,
          message: `Flight ${leg.flightNumber} allows at most ${max} extra bag(s) per passenger`,
        },
      ];
    }
    // Each extra bag has the same weight limit as the cabin's free bags.
    if (bags > 0 && weight !== undefined && weight > bags * leg.maxKgPerBag) {
      return [
        {
          field: `passengers[${index}].extraBagsWeightKg`,
          message: `Flight ${leg.flightNumber} allows ${leg.maxKgPerBag} kg per bag, so at most ${bags * leg.maxKgPerBag} kg for ${bags} extra bag(s)`,
        },
      ];
    }
  }
  return [];
}

/**
 * FLT-19: validates every passenger of the request against the legs and counts the party. All problems
 * are reported together, in passenger order, followed by the party-composition problems (e.g. infants
 * outnumbering adults).
 */
export function validatePassengers(
  passengers: readonly PassengerInput[],
  legs: readonly BookableCabin[],
  now: Date,
): { errors: FieldError[]; counts: PartyCounts } {
  const errors: FieldError[] = [];
  const counts: PartyCounts = { adults: 0, children: 0, infants: 0 };
  const documents = new Map<string, number>();
  passengers.forEach((p, i) => {
    errors.push(...ageErrors(p, i, legs, now));
    // One document number per passenger, compared case-insensitively.
    const docKey = p.documentNumber.toUpperCase();
    const first = documents.get(docKey);
    if (first === undefined) {
      documents.set(docKey, i);
    } else {
      errors.push({
        field: `passengers[${i}].documentNumber`,
        message: `The same document number is already used by passenger ${first + 1}`,
      });
    }
    counts[COUNT_KEY[p.type]]++;
    errors.push(
      ...bagWeightErrors(
        p.extraBags ?? 0,
        p.extraBagsWeightKg,
        `passengers[${i}].extraBagsWeightKg`,
      ),
      ...bagLimitErrors(p, i, legs),
    );
  });
  errors.push(
    ...partyErrors(counts).map((e) => ({
      field: 'passengers',
      message: e.message,
    })),
  );
  return { errors, counts };
}

/** The passengers as stored and quoted: names trimmed, document upper-cased, bag fields filled in. */
function normalisePassengers(
  passengers: readonly PassengerInput[],
): PassengerDto[] {
  return passengers.map((p) => ({
    type: p.type,
    firstName: p.firstName.trim(),
    lastName: p.lastName.trim(),
    dateOfBirth: p.dateOfBirth,
    documentNumber: p.documentNumber.toUpperCase(),
    extraBags: p.extraBags ?? 0,
    extraBagsWeightKg: p.extraBagsWeightKg ?? null,
  }));
}

/**
 * FLT-21: prices a validated request. Each leg is priced for the whole party (infants at their own
 * fare), extra bags are charged once per bag per leg, and the seats counted are adults plus children.
 * Money is added in minor units only.
 */
export function buildPlan(
  passengers: readonly PassengerInput[],
  legs: BookableCabin[],
  counts: PartyCounts,
  currency: string,
): Plan {
  const outbound = legs[0];
  const prices = legs.map((leg) => priceParty(leg.fareMinor, counts));
  const totalBags = passengers.reduce((n, p) => n + (p.extraBags ?? 0), 0);
  const extraBagsMinor = sumMinor(
    legs.map((leg) =>
      multiplyMinor(leg.extraBaggage?.pricePerBagMinor ?? 0, totalBags),
    ),
  );
  const seats = prices[0].seats;
  return {
    legs,
    seats,
    quote: {
      tripType: legs.length > 1 ? TripType.RoundTrip : TripType.OneWay,
      segments: legs.map((leg, i) => ({
        flightId: leg.flightId,
        cabinId: leg.cabinId,
        cabinClass: leg.cabinClass,
        flightNumber: leg.flightNumber,
        from: leg.from,
        to: leg.to,
        departureUtc: leg.departureUtc,
        arrivalUtc: leg.arrivalUtc,
        seats,
        fareMinor: leg.fareMinor,
        infantFareMinor: prices[i].infantFareMinor,
      })),
      passengers: normalisePassengers(passengers),
      fareMinor: outbound.fareMinor,
      infantFareMinor: prices[0].infantFareMinor,
      extraBagsMinor,
      totalMinor: sumMinor([
        ...prices.map((p) => p.totalMinor),
        extraBagsMinor,
      ]),
      currency,
    },
  };
}
