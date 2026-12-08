import { Logger } from '@nestjs/common';
import type { ReferenceService } from '../../common/contracts';
import { isValidTimeZone, utcToLocalIso } from '../../common/utils/dates';

/** Airport-local fields of a flight leg (GEN-06); every field is absent when the zone is unknown. */
export interface LocalTimes {
  departureLocal?: string;
  arrivalLocal?: string;
  departureTimeZone?: string;
  arrivalTimeZone?: string;
}

/**
 * GEN-06: IATA code -> IANA zone, one reference lookup per distinct airport. A failed or zone-less
 * lookup leaves the code out of the map (callers then show UTC only, with a warning); it never throws.
 */
export async function airportZones(
  reference: ReferenceService,
  codes: readonly string[],
  logger: Logger,
): Promise<Map<string, string>> {
  const unique = [...new Set(codes)];
  const zones = new Map<string, string>();
  const airports = await Promise.all(
    unique.map(async (code) => {
      try {
        return await reference.getAirport(code);
      } catch (err) {
        logger.warn(
          `Airport ${code} lookup failed (${err instanceof Error ? err.message : String(err)}); showing UTC (GEN-06)`,
        );
        return null;
      }
    }),
  );
  unique.forEach((code, i) => {
    const zone = airports[i]?.timeZone;
    if (zone && isValidTimeZone(zone)) {
      zones.set(code, zone);
    } else if (airports[i]) {
      logger.warn(
        `Airport ${code} has no valid time zone in the reference data; showing UTC (GEN-06)`,
      );
    }
  });
  return zones;
}

/** The local-time fields for the legs whose airport zone is known. */
export function localTimes(
  leg: { from: string; to: string; departureUtc: Date; arrivalUtc: Date },
  zones: ReadonlyMap<string, string>,
): LocalTimes {
  const dep = zones.get(leg.from);
  const arr = zones.get(leg.to);
  return {
    ...(dep && {
      departureLocal: utcToLocalIso(leg.departureUtc, dep),
      departureTimeZone: dep,
    }),
    ...(arr && {
      arrivalLocal: utcToLocalIso(leg.arrivalUtc, arr),
      arrivalTimeZone: arr,
    }),
  };
}
