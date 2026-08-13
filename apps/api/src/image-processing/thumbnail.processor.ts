import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ImageProcessingService } from './image-processing.service';
import { THUMBNAIL_QUEUE, THUMBNAIL_JOB } from './queues';

interface ThumbnailJobData {
  projectId: string;
  imageKey: string;
}

@Processor(THUMBNAIL_QUEUE)
export class ThumbnailProcessor extends WorkerHost {
  private readonly logger = new Logger(ThumbnailProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly imageProcessing: ImageProcessingService,
  ) {
    super();
  }

  async process(job: Job<ThumbnailJobData>) {
    if (job.name !== THUMBNAIL_JOB) return;

    const { projectId, imageKey } = job.data;
    this.logger.log(`Generating thumbnail for project ${projectId}`);

    const imageBuffer = await this.storage.get(imageKey);
    const thumbnail = await this.imageProcessing.generateThumbnail(imageBuffer);

    const thumbnailKey = `thumbnails/${projectId}/thumb.jpg`;
    await this.storage.put(thumbnailKey, thumbnail, 'image/jpeg');

    await this.prisma.project.update({
      where: { id: projectId },
      data: { thumbnailKey },
    });

    this.logger.log(`Thumbnail generated for project ${projectId}`);
  }
}
