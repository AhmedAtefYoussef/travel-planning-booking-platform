/**
 * Audit trail contract (GEN-07). Append-only entries written by admin actions. Types and enums only.
 * Register under AUDIT_SERVICE.
 */

import type { ClientSession } from 'mongoose';
import type { Role } from '../auth/auth.types';

/* ----------------------------------------------------------------------------------------------
 * Audit (GEN-07, TRVL-162). Append-only. Implemented in modules/audit. Register under AUDIT_SERVICE.
 * -------------------------------------------------------------------------------------------- */

export enum AuditAction {
  CreateModerator = 'CREATE_MODERATOR',
  /** FLT-01 / HTL-01: an admin created an airline or a hotel (target AIRLINE or HOTEL). */
  CreateProvider = 'CREATE_PROVIDER',
  ResetPassword = 'RESET_PASSWORD',
  SuspendAccount = 'SUSPEND_ACCOUNT',
  ReactivateAccount = 'REACTIVATE_ACCOUNT',
  DeactivateProvider = 'DEACTIVATE_PROVIDER',
  ReactivateProvider = 'REACTIVATE_PROVIDER',
  ResolveReport = 'RESOLVE_REPORT',
  HideContent = 'HIDE_CONTENT',
  DeleteContent = 'DELETE_CONTENT',
  /** GEN-08 / HTL-01: an admin (not the hotel's moderator) uploaded photos to a hotel (target HOTEL). */
  AddHotelImages = 'ADD_HOTEL_IMAGES',
  /** GEN-08 / HTL-01: an admin deleted an uploaded hotel photo (target HOTEL). */
  RemoveHotelImage = 'REMOVE_HOTEL_IMAGE',
  /** GEN-08 / FLT-01: an admin set or replaced an airline logo (target AIRLINE); metadata.replaced = there was a previous logo. */
  SetAirlineLogo = 'SET_AIRLINE_LOGO',
}

export enum AuditTargetType {
  User = 'USER',
  Airline = 'AIRLINE',
  Hotel = 'HOTEL',
  Report = 'REPORT',
  Post = 'POST',
  Comment = 'COMMENT',
  Review = 'REVIEW',
  Itinerary = 'ITINERARY',
}

export interface AuditEntry {
  actor: { id: string; role: Role };
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: string;
  reason?: string;
  /** Small before/after summary. Never secrets or passwords. */
  metadata?: Record<string, unknown>;
}

export interface AuditService {
  /** Pass the caller's session so the audit entry commits or aborts with the admin action. */
  record(entry: AuditEntry, session?: ClientSession): Promise<void>;
}
