import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Connection } from 'mongoose';
import { LocalDiskUploadsService } from './local-disk-uploads.service';

export const UPLOADED_IMAGES_COLLECTION = 'uploaded_images';

export interface StoredImageDoc {
  folder: string;
  file: string;
  contentType: 'image/jpeg' | 'image/png';
  data: Buffer;
  createdAt: Date;
}

/** The image's bytes: the driver hands back a Buffer or a BSON Binary depending on its settings. */
export function storedBytes(doc: StoredImageDoc): Buffer {
  const data = doc.data as Buffer | { buffer: Uint8Array; position: number };
  return Buffer.isBuffer(data)
    ? data
    : Buffer.from(data.buffer.subarray(0, data.position));
}

/**
 * GEN-08 image storage in MongoDB, for a host without a persistent disk (Vercel functions). Same checks,
 * same URLs (/uploads/<folder>/<uuid>.<ext>) as the disk store; only where the bytes live differs, and
 * they are served by serveStoredImages (app.setup.ts). One document per image, at most 5 MB each.
 */
@Injectable()
export class MongoUploadsService extends LocalDiskUploadsService {
  private readonly mongoLogger = new Logger(MongoUploadsService.name);
  private indexReady?: Promise<unknown>;

  constructor(
    config: ConfigService,
    private readonly connection: Connection,
  ) {
    super(config);
  }

  private collection() {
    return this.connection.collection<StoredImageDoc>(
      UPLOADED_IMAGES_COLLECTION,
    );
  }

  protected override async prepare(): Promise<void> {
    this.indexReady ??= this.collection().createIndex(
      { folder: 1, file: 1 },
      { unique: true },
    );
    await this.indexReady;
  }

  protected override async put(
    folder: string,
    file: string,
    buffer: Buffer,
  ): Promise<void> {
    await this.collection().insertOne({
      folder,
      file,
      contentType: file.endsWith('.png') ? 'image/png' : 'image/jpeg',
      data: buffer,
      createdAt: new Date(),
    });
  }

  protected override async discard(
    folder: string,
    file: string,
  ): Promise<void> {
    try {
      await this.collection().deleteOne({ folder, file });
    } catch (err) {
      // Leaves an orphan image at worst; the caller's own outcome must not change because of it.
      this.mongoLogger.warn(
        `Could not delete ${folder}/${file}: ${(err as Error).message}`,
      );
    }
  }
}
