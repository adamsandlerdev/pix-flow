import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CreateExportDto } from './dto/create-export.dto';
import { EXPORT_QUEUE, EXPORT_JOB } from '../image-processing/queues';

@Injectable()
export class ExportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    @InjectQueue(EXPORT_QUEUE) private readonly exportQueue: Queue,
  ) {}

  async createExport(projectId: string, organizationId: string, dto: CreateExportDto) {
    const project = await this.assertProjectOwnership(projectId, organizationId);
    if (!project.originalImageKey) {
      throw new BadRequestException('Project has no uploaded image');
    }

    const version = await this.prisma.projectVersion.findUnique({
      where: { id: dto.versionId },
    });
    if (!version || version.projectId !== projectId) {
      throw new NotFoundException('Version not found');
    }

    const exportJob = await this.prisma.exportJob.create({
      data: { projectId, versionId: dto.versionId, status: 'QUEUED' },
    });

    const job = await this.exportQueue.add(
      EXPORT_JOB,
      { exportJobId: exportJob.id, projectId, versionId: dto.versionId },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 3000 },
        jobId: `export-${exportJob.id}`,
        removeOnComplete: { age: 86400 },
        removeOnFail: false,
      },
    );

    await this.prisma.exportJob.update({
      where: { id: exportJob.id },
      data: { jobId: job.id },
    });

    return exportJob;
  }

  async findOne(exportId: string, organizationId: string) {
    const exportJob = await this.prisma.exportJob.findUnique({
      where: { id: exportId },
      include: { project: true },
    });
    if (!exportJob) throw new NotFoundException('Export not found');
    if (exportJob.project.organizationId !== organizationId) throw new ForbiddenException();

    return exportJob;
  }

  async getDownloadUrl(exportId: string, organizationId: string) {
    const exportJob = await this.findOne(exportId, organizationId);

    if (exportJob.status !== 'COMPLETED' || !exportJob.outputKey) {
      throw new BadRequestException('Export is not ready');
    }

    const url = await this.storage.generateDownloadUrl(exportJob.outputKey, 600);
    return { url };
  }

  private async assertProjectOwnership(projectId: string, organizationId: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException('Project not found');
    if (project.organizationId !== organizationId) throw new ForbiddenException();
    return project;
  }
}
