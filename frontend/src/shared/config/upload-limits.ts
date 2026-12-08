/**
 * Upload limits (GEN-08). The backend stays the authority (5 MB per image, 5 images per request, JPG or
 * PNG only); these mirror its limits so the app can refuse an oversized request early, in the API's own
 * error shape.
 */
export const UPLOAD_LIMITS = {
  mimeTypes: ['image/jpeg', 'image/png'],
  maxBytes: 5 * 1024 * 1024,
  maxImages: 5,
} as const;

/**
 * Largest request body Next.js buffers while proxying /api: five 5 MB images plus 1 MB of multipart
 * overhead and text fields. Bigger bodies are truncated by Next.js (the API then cannot parse them and
 * the visitor sees a plain-text 500), so proxy.ts refuses them first with a 413 in the API's shape.
 */
export const MAX_PROXY_BODY_BYTES =
  UPLOAD_LIMITS.maxImages * UPLOAD_LIMITS.maxBytes + 1024 * 1024;
