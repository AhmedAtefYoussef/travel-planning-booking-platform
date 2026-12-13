/**
 * Notifications contract (GEN-01). Types and enums only. Register under NOTIFICATIONS_SERVICE.
 */

import type { ClientSession } from 'mongoose';

/* ----------------------------------------------------------------------------------------------
 * Notifications (GEN-01, Ahmed). Register under NOTIFICATIONS_SERVICE.
 * -------------------------------------------------------------------------------------------- */

export enum NotificationType {
  BookingConfirmed = 'BOOKING_CONFIRMED',
  BookingCancelled = 'BOOKING_CANCELLED',
  RefundIssued = 'REFUND_ISSUED',
  RefundUpdated = 'REFUND_UPDATED',
  FlightScheduleChanged = 'FLIGHT_SCHEDULE_CHANGED',
  AccountSuspended = 'ACCOUNT_SUSPENDED',
  AccountReactivated = 'ACCOUNT_REACTIVATED',
  ProviderDeactivated = 'PROVIDER_DEACTIVATED',
  ProviderReactivated = 'PROVIDER_REACTIVATED',
}

export interface NotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  /** Frontend route to open, e.g. /bookings/flights/<id>. */
  link?: string;
}

export interface NotificationsService {
  notify(input: NotificationInput, session?: ClientSession): Promise<void>;
  notifyMany(
    inputs: NotificationInput[],
    session?: ClientSession,
  ): Promise<void>;
}
