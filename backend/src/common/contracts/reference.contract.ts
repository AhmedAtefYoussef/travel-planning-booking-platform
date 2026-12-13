/**
 * Reference data contract (GEN-12, FLT-02): countries, cities, airports, attractions and currencies.
 * Types only, no behaviour. Register under REFERENCE_SERVICE.
 */

/* ----------------------------------------------------------------------------------------------
 * Reference data (GEN-12, FLT-02, Joudy -> all). Seeded from the official datasets; ids are the
 * dataset ids (IATA code, city_id, ISO country code). Register under REFERENCE_SERVICE.
 * -------------------------------------------------------------------------------------------- */

export interface Country {
  code: string;
  name: string;
  currency: string;
}
export interface City {
  cityId: string;
  name: string;
  countryCode: string;
}
export interface Airport {
  iataCode: string;
  name: string;
  cityId: string;
  countryCode: string;
  /** IANA zone, e.g. Africa/Cairo (GEN-06). */
  timeZone: string;
}
export interface Attraction {
  attractionId: string;
  name: string;
  cityId: string;
}
/** A seeded currency (GEN-12) with its minor-unit digits (USD 2, JPY 0), used by ITN-18 conversion. */
export interface CurrencyInfo {
  code: string;
  name: string;
  minorUnits: number;
}

export interface ReferenceService {
  getAirport(iataCode: string): Promise<Airport | null>;
  getCity(cityId: string): Promise<City | null>;
  getCountry(code: string): Promise<Country | null>;
  /** The known cities among `cityIds`, in one query; unknown ids are simply absent. */
  getCities(cityIds: readonly string[]): Promise<City[]>;
  /** The known countries among `codes` (case-insensitive), in one query; unknown codes are absent. */
  getCountries(codes: readonly string[]): Promise<Country[]>;
  listAirports(): Promise<Airport[]>;
  /** The airports of these cities, by IATA code, in one query. */
  listAirportsInCities(cityIds: readonly string[]): Promise<Airport[]>;
  listCities(countryCode?: string): Promise<City[]>;
  listCountries(): Promise<Country[]>;
  listAttractions(cityId: string): Promise<Attraction[]>;
  /** Seeded currencies sorted by code (ITN-18, PAY-04). */
  listCurrencies(): Promise<CurrencyInfo[]>;
}
