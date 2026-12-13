/**
 * Barrel re-exporting the per-domain service contracts (flights, hotels, currency, reference, audit,
 * notifications, uploads, users, booking lookups, provider status, itineraries, mail). Kept so existing
 * `services.contract` imports keep compiling; new code may import the domain file directly.
 */
export * from './audit.contract';
export * from './booking-lookups.contract';
export * from './currency.contract';
export * from './flights.contract';
export * from './hotels.contract';
export * from './itineraries.contract';
export * from './mail.contract';
export * from './notifications.contract';
export * from './provider-status.contract';
export * from './reference.contract';
export * from './uploads.contract';
export * from './users.contract';
