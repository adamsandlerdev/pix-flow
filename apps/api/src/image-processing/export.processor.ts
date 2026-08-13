import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ImageProcessingService, EditConfiguration } from './image-processing.service';
import { EXPORT_QUEUE, EXPORT_JOB } from './queues';

interface ExportJobData {
  exportJobId: string;
  projectId: string;
  versionId: string;
}

@Processor(EXPORT_QUEUE)
export class ExportProcessor extends WorkerHost {
  private readonly logger = new Logger(ExportProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly imageProcessing: ImageProcessingService,
  ) {
    super();
  }

  async process(job: Job<ExportJobData>) {
    if (job.name !== EXPORT_JOB) return;

    const { exportJobId, projectId, versionId } = job.data;
    this.logger.log(`Processing export ${exportJobId}`);

    // Idempotency: skip if already completed
    const exportJob = await this.prisma.exportJob.findUnique({ where: { id: exportJobId } });
    if (!exportJob) {
      this.logger.warn(`Export job ${exportJobId} not found — skipping`);
      return;
    }
    if (exportJob.status === 'COMPLETED') {
      this.logger.log(`Export ${exportJobId} already completed — idempotent skip`);
      return;
    }

    await this.prisma.exportJob.update({
      where: { id: exportJobId },
      data: { status: 'PROCESSING' },
    });

    try {
      const project = await this.prisma.project.findUnique({ where: { id: projectId } });
      if (!project?.originalImageKey) throw new Error('Project has no original image');

      const version = await this.prisma.projectVersion.findUnique({ where: { id: versionId } });
      if (!version) throw new Error('Version not found');

      const originalBuffer = await this.storage.get(project.originalImageKey);
      const config = version.configuration as EditConfiguration;

      const processedBuffer = await this.imageProcessing.processImage(originalBuffer, config);

      const outputKey = `exports/${exportJobId}/result.jpg`;
      await this.storage.put(outputKey, processedBuffer, 'image/jpeg');

      await this.prisma.exportJob.update({
        where: { id: exportJobId },
        data: { status: 'COMPLETED', outputKey },
      });

      this.logger.log(`Export ${exportJobId} completed`);
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      this.logger.error(`Export ${exportJobId} failed: ${error}`);

      await this.prisma.exportJob.update({
        where: { id: exportJobId },
        data: { status: 'FAILED', error },
      });

      throw err;
    }
  }
}
