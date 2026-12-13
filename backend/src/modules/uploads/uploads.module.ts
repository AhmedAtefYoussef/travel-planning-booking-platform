import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { UPLOADS_SERVICE } from '../../common/contracts';
import { LocalDiskUploadsService } from './local-disk-uploads.service';
import { MongoUploadsService } from './mongo-uploads.service';

/**
 * GEN-08 image uploads. Global so hotels, airlines, blog (BLG-10) and itineraries (ITN-12) inject
 * UPLOADS_SERVICE without importing this module; the files are served from /uploads/ (app.setup.ts).
 * UPLOAD_STORAGE=mongo keeps the images in MongoDB instead of on disk, for hosts without a persistent disk.
 */
@Global()
@Module({
  providers: [
    LocalDiskUploadsService,
    {
      provide: UPLOADS_SERVICE,
      inject: [
        ConfigService,
        LocalDiskUploadsService,
        { token: getConnectionToken(), optional: true },
      ],
      useFactory: (
        config: ConfigService,
        disk: LocalDiskUploadsService,
        connection?: Connection,
      ) =>
        config.get<string>('UPLOAD_STORAGE') === 'mongo' && connection
          ? new MongoUploadsService(config, connection)
          : disk,
    },
  ],
  exports: [UPLOADS_SERVICE],
})
export class UploadsModule {}
