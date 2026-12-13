/**
 * Image uploads contract (GEN-08): limits, file shapes and the storage service. Register under UPLOADS_SERVICE.
 */

/* ----------------------------------------------------------------------------------------------
 * Uploads (GEN-08). Register under UPLOADS_SERVICE.
 * -------------------------------------------------------------------------------------------- */

export const UPLOAD_LIMITS = {
  mimeTypes: ['image/jpeg', 'image/png'] as const,
  maxBytes: 5 * 1024 * 1024,
  /** Posts, activities and hotels. */
  maxImagesPerEntity: 5,
  maxAirlineLogos: 1,
} as const;

export type UploadEntityType = 'POST' | 'ACTIVITY' | 'HOTEL' | 'AIRLINE_LOGO';

export interface UploadedFileLike {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface StoredImage {
  imageId: string;
  /** Public URL served by the backend, e.g. /uploads/posts/<file>.jpg */
  url: string;
}

export interface UploadsService {
  /**
   * Validates type (by content, not just extension), size and the per-entity limit, given how many
   * images the entity already has; rejects the whole batch with 400 on any violation.
   */
  saveImages(
    files: UploadedFileLike[],
    target: {
      entityType: UploadEntityType;
      entityId: string;
      existingCount: number;
    },
  ): Promise<StoredImage[]>;
  deleteImage(url: string): Promise<void>;
}
