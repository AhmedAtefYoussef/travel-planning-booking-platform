/**
 * Browser calls for the hotel moderator's changes (FE-09). Each returns the API's answer or throws an
 * ApiError whose fieldErrors the forms place next to their inputs (GEN-02). The API enforces every
 * rule and the hotel scope (ACC-11, GEN-13).
 */
import { api, unwrap } from '@/shared/api/client';
import type { Schemas } from '@/shared/api/types';

/** HTL-01: any subset of the profile; photos and amenities replace the current lists. */
export const updateHotel = (id: string, body: Schemas['UpdateHotelDto']) =>
  unwrap(api.PATCH('/api/hotels/{id}', { params: { path: { id } }, body }));

/** GEN-08: 1 to 5 JPG/PNG files in the multipart field "images"; the API appends their URLs. */
export const uploadHotelImages = (id: string, files: readonly File[]) => {
  const form = new FormData();
  for (const file of files) form.append('images', file);
  return unwrap(
    api.POST('/api/hotels/{id}/images', {
      params: { path: { id } },
      body: { images: [] },
      bodySerializer: () => form,
    }),
  );
};

/** GEN-08: removes an uploaded photo from the hotel and deletes its file. */
export const deleteHotelImage = (id: string, imageId: string) =>
  unwrap(
    api.DELETE('/api/hotels/{id}/images/{imageId}', {
      params: { path: { id, imageId } },
    }),
  );

/** HTL-09 and HTL-10: replaces the times and the whole list of cancellation tiers. */
export const setHotelPolicies = (
  id: string,
  body: Schemas['SetHotelPoliciesDto'],
) =>
  unwrap(
    api.PUT('/api/hotels/{id}/policies', { params: { path: { id } }, body }),
  );

/** HTL-03: a new room, active with no bookable dates yet. */
export const createRoom = (id: string, body: Schemas['CreateRoomDto']) =>
  unwrap(
    api.POST('/api/hotels/{id}/rooms', { params: { path: { id } }, body }),
  );

/** HTL-05 / HTL-06: beds, occupancy, price, or isActive to deactivate or reactivate. */
export const updateRoom = (
  id: string,
  roomId: string,
  body: Schemas['UpdateRoomDto'],
) =>
  unwrap(
    api.PATCH('/api/hotels/{id}/rooms/{roomId}', {
      params: { path: { id, roomId } },
      body,
    }),
  );

/** HTL-06: only a room that was never reserved (409 otherwise: deactivate it instead). */
export const deleteRoom = (id: string, roomId: string) =>
  unwrap(
    api.DELETE('/api/hotels/{id}/rooms/{roomId}', {
      params: { path: { id, roomId } },
    }),
  );

type Ranges = { ranges: { from: string; to: string }[] };

/** HTL-04: more bookable dates (409 if they overlap dates already bookable). */
export const addRoomRanges = (id: string, roomId: string, body: Ranges) =>
  unwrap(
    api.POST('/api/hotels/{id}/rooms/{roomId}/availability', {
      params: { path: { id, roomId } },
      body,
    }),
  );

/**
 * HTL-05: replaces ALL of the room's bookable ranges with this list; an empty list clears them. 409
 * when a booked or held night would fall outside the new ranges (nothing changes).
 */
export const replaceRoomRanges = (id: string, roomId: string, body: Ranges) =>
  unwrap(
    api.PATCH('/api/hotels/{id}/rooms/{roomId}/availability', {
      params: { path: { id, roomId } },
      body,
    }),
  );

/** HTL-06: block nights; booked or held nights are refused (409). */
export const blockRoomNights = (id: string, roomId: string, body: Ranges) =>
  unwrap(
    api.POST('/api/hotels/{id}/rooms/{roomId}/blocks', {
      params: { path: { id, roomId } },
      body,
    }),
  );

/** HTL-06: unblock nights; nights that aren't blocked are left alone. */
export const unblockRoomNights = (id: string, roomId: string, body: Ranges) =>
  unwrap(
    api.DELETE('/api/hotels/{id}/rooms/{roomId}/blocks', {
      params: { path: { id, roomId } },
      body,
    }),
  );

/** HTL-26: the first reply to a review of this hotel (409 when it already has one). */
export const replyToReview = (reviewId: string, body: Schemas['ReplyDto']) =>
  unwrap(
    api.POST('/api/reviews/{id}/reply', {
      params: { path: { id: reviewId } },
      body,
    }),
  );

/** HTL-26: replaces the text of the existing reply. */
export const editReviewReply = (reviewId: string, body: Schemas['ReplyDto']) =>
  unwrap(
    api.PATCH('/api/reviews/{id}/reply', {
      params: { path: { id: reviewId } },
      body,
    }),
  );

/** HTL-26: removes the reply; the review can be answered again. */
export const deleteReviewReply = (reviewId: string) =>
  unwrap(
    api.DELETE('/api/reviews/{id}/reply', {
      params: { path: { id: reviewId } },
    }),
  );
