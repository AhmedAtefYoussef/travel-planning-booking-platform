import 'server-only';

/** Server-only entry of the hotel dashboard (session check and data loading). */
export {
  assignedHotelId,
  getManagedHotel,
  type ManagedHotel,
} from './api/dashboard.server';
