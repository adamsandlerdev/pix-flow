import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import configuration from './config/configuration';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';
import { ImageProcessingModule } from './image-processing/image-processing.module';
import { ThumbnailProcessor } from './image-processing/thumbnail.processor';
import { ExportProcessor } from './image-processing/export.processor';
import { THUMBNAIL_QUEUE, EXPORT_QUEUE } from './image-processing/queues';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        connection: {
          host: cfg.get<string>('redis.host'),
          port: cfg.get<number>('redis.port'),
        },
      }),
    }),
    BullModule.registerQueue({ name: THUMBNAIL_QUEUE }),
    BullModule.registerQueue({ name: EXPORT_QUEUE }),
    PrismaModule,
    StorageModule,
    ImageProcessingModule,
  ],
  providers: [ThumbnailProcessor, ExportProcessor],
})
export class WorkerModule {}
