/**
 * Provider status contract (ACC-15): activating and deactivating an airline or a hotel. Types only.
 * Register under AIRLINE_STATUS and HOTEL_STATUS.
 */

import type { ClientSession } from 'mongoose';

/* ----------------------------------------------------------------------------------------------
 * Provider status (ACC-15). The flights module provides it for airlines under AIRLINE_STATUS and the
 * hotels module for hotels under HOTEL_STATUS. Deactivation only flips `isActive`: search and booking
 * already read it (ACTIVE_PROVIDER_FILTER, FLIGHT_INVENTORY, HOTEL_INVENTORY), and Confirmed bookings
 * are never touched.
 * -------------------------------------------------------------------------------------------- */

export interface ProviderState {
  id: string;
  name: string;
  isActive: boolean;
}

export interface ProviderStatus {
  /** The provider, or null when none of this type has the id (also for a malformed id). */
  find(
    providerId: string,
    session?: ClientSession,
  ): Promise<ProviderState | null>;
  /** The providers of this type among `providerIds`, in one query; unknown or malformed ids are absent. */
  findMany(providerIds: readonly string[]): Promise<ProviderState[]>;
  /**
   * Sets `isActive` only if it currently has the other value (one conditional update). Returns false,
   * changing nothing, when it already had that value or does not exist.
   */
  setActive(
    providerId: string,
    active: boolean,
    session: ClientSession,
  ): Promise<boolean>;
}
