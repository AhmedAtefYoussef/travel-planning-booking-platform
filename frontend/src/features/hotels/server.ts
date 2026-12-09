import 'server-only';

/** Server-only entry of the hotels feature (data loading and server-rendered views). */
export { listDestinations, type Destination } from './api/places.server';
export {
  searchHotels,
  type HotelResult,
  type SearchOutcome,
} from './api/search.server';
export { SearchResults } from './ui/search-results';
export {
  getHotelDetails,
  getHotelReviews,
  type HotelDetails,
  type HotelReview,
  type HotelReviews as HotelReviewsPage,
} from './api/details.server';
export { HotelProfile } from './ui/hotel-profile';
export { HotelPolicies } from './ui/hotel-policies';
export { HotelReviews } from './ui/hotel-reviews';
export { getFreeRooms, type FreeRoom } from './api/rooms.server';
export { FreeRooms } from './ui/free-rooms';
