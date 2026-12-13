/**
 * Currency conversion contract (ITN-18). Types only, no behaviour. Register under CURRENCY_SERVICE.
 */

/* ----------------------------------------------------------------------------------------------
 * Currency (ITN-18, Ahmed -> Malak). Register under CURRENCY_SERVICE.
 * -------------------------------------------------------------------------------------------- */

export interface Conversion {
  amountMinor: number;
  rate: number;
  /** Day of the cached rate shown to the user (ITN-18), YYYY-MM-DD. */
  rateDate: string;
}

export interface CurrencyService {
  /**
   * Converts using the latest cached daily rate. Throws 400 for an unsupported code and
   * 503 EXCHANGE_RATE_UNAVAILABLE when no rate exists (never converts with a missing rate).
   */
  convert(amountMinor: number, from: string, to: string): Promise<Conversion>;
  supportedCurrencies(): Promise<string[]>;
}
