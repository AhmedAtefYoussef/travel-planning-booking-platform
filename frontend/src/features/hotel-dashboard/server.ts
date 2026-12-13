import 'server-only';

/** Server-only entry of the hotel dashboard (session check and data loading). */
export {
  assignedHotelId,
  getManagedHotel,
  type ManagedHotel,
} from './api/dashboard.server';
export {
  getHotelReservations,
  getRoomCalendar,
  type HotelReservation,
  type RoomCalendar,
} from './api/dashboard.server';
export {
  getManagedRoom,
  listManagedRooms,
  type ManagedRoom,
} from './api/dashboard.server';
export {
  getManagedReviews,
  type ManagedReview,
  type ManagedReviews,
} from './api/dashboard.server';
