/**
 * Itineraries contracts: budget totals the itineraries module reads (ITN-14, ITN-16, ITN-18) and the public
 * itineraries of an author the blog reads (BLG-12, ITN-20). Types only, no behaviour.
 * Register under ITINERARY_BUDGETS and PUBLIC_ITINERARIES.
 */

/* ----------------------------------------------------------------------------------------------
 * Itinerary budgets (ITN-14, ITN-16, Malak -> itineraries). The budgets module provides it under
 * ITINERARY_BUDGETS. Itineraries inject it with @Optional(): until it is provided, day subtotals
 * (ITN-09) count activity costs only, and deleting or cloning an itinerary (ITN-01, ITN-07, ITN-21)
 * has no budget rows to touch. Amounts stay in their own currency; conversion is ITN-18's job.
 * -------------------------------------------------------------------------------------------- */

export interface MoneyAmount {
  /** Uppercase ISO 4217 code. */
  currency: string;
  /** Integer minor units (ADR-0004). */
  amountMinor: number;
}

export interface ItineraryDayBudget {
  /** The embedded itinerary day's _id. */
  dayId: string;
  /** Budget entries and transport costs of that day, summed per currency. */
  amounts: MoneyAmount[];
}

export interface ItineraryBudgets {
  /** Per-day totals of budget entries and transport costs, for days that have any. */
  dayTotals(itineraryId: string): Promise<ItineraryDayBudget[]>;
  /** ITN-07: removes the budget rows of deleted days. */
  deleteForDays(itineraryId: string, dayIds: string[]): Promise<void>;
  /** ITN-01: removes every budget row of a deleted itinerary. */
  deleteForItinerary(itineraryId: string): Promise<void>;
  /**
   * ITN-21: copies every budget row of `sourceId` to `targetId`, mapping each source day id to the
   * clone's day id. Rows of days missing from the map are skipped.
   */
  cloneForItinerary(
    sourceId: string,
    targetId: string,
    dayIdMap: ReadonlyMap<string, string>,
  ): Promise<void>;
}

/* ----------------------------------------------------------------------------------------------
 * Public itineraries of an author (BLG-12, itineraries -> blog). The itineraries module provides it
 * under PUBLIC_ITINERARIES: only PUBLIC itineraries that an admin has not hidden (ITN-20, GEN-10), newest
 * update first, PAGE_SIZE per page (GEN-05). The blog never reads the itineraries collection itself.
 * -------------------------------------------------------------------------------------------- */

export interface PublicItinerarySummary {
  id: string;
  title: string;
  /** ISO 3166-1 alpha-2 codes. */
  countries: string[];
  /** Calendar date YYYY-MM-DD. */
  startDate: string;
  /** Number of days. */
  days: number;
}

export interface PublicItineraries {
  /**
   * BLG-13: the itinerary's id and title when it belongs to this user and every reader can open it
   * (PUBLIC and not hidden by an admin, ITN-20, GEN-10); null otherwise.
   */
  publicOfOwner(
    itineraryId: string,
    ownerId: string,
  ): Promise<{ id: string; title: string } | null>;
  /** One page of the author's public itineraries and how many there are in all. */
  ofAuthor(
    authorId: string,
    page: number,
  ): Promise<{ items: PublicItinerarySummary[]; total: number }>;
}
