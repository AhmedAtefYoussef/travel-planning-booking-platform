/** Hotel search (FE-08: HTL-11, HTL-12). Client-safe entry. */
export {
  defaultValues,
  parseHotelSearch,
  toQueryString,
  type FieldErrors,
  type HotelSearch,
  type SearchFormValues,
} from './model/search-params';
export { SearchForm, type DestinationOption } from './ui/search-form';
export { SearchPanel } from '@/shared/ui/search-panel';
export { SearchSummary } from './ui/search-summary';
export { ResultsToolbar } from './ui/results-toolbar';
export {
  isHotelId,
  reviewsHref,
  reviewsPage,
  searchQuery,
} from './model/details';
export { listHref, roomsPage } from './model/details';
export { parseStay, type Stay } from './model/selection';
export { StayForm } from './ui/stay-form';
export { RoomSelection, SelectionBar } from './ui/room-selection';
