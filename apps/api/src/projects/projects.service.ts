import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ImageProcessingService } from '../image-processing/image-processing.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { UploadUrlDto } from './dto/upload-url.dto';
import { ConfirmUploadDto } from './dto/confirm-upload.dto';
import { THUMBNAIL_QUEUE, THUMBNAIL_JOB } from '../image-processing/queues';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly imageProcessing: ImageProcessingService,
    @InjectQueue(THUMBNAIL_QUEUE) private readonly thumbnailQueue: Queue,
  ) {}

  async findAll(organizationId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [projects, total] = await Promise.all([
      this.prisma.project.findMany({
        where: { organizationId },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.project.count({ where: { organizationId } }),
    ]);

    const projectsWithUrls = await Promise.all(
      projects.map(async (p) => ({
        ...p,
        thumbnailUrl: p.thumbnailKey ? await this.storage.generateDownloadUrl(p.thumbnailKey) : null,
      })),
    );

    return { data: projectsWithUrls, total, page, limit };
  }

  async findOne(id: string, organizationId: string) {
    const project = await this.prisma.project.findUnique({ where: { id } });
    if (!project) throw new NotFoundException('Project not found');
    if (project.organizationId !== organizationId) throw new ForbiddenException();

    return {
      ...project,
      thumbnailUrl: project.thumbnailKey
        ? await this.storage.generateDownloadUrl(project.thumbnailKey)
        : null,
      imageUrl: project.originalImageKey
        ? await this.storage.generateDownloadUrl(project.originalImageKey)
        : null,
    };
  }

  async create(organizationId: string, dto: CreateProjectDto) {
    return this.prisma.project.create({
      data: { name: dto.name, organizationId },
    });
  }

  async update(id: string, organizationId: string, dto: UpdateProjectDto) {
    await this.assertOwnership(id, organizationId);
    return this.prisma.project.update({ where: { id }, data: dto });
  }

  async remove(id: string, organizationId: string) {
    const project = await this.assertOwnership(id, organizationId);

    if (project.originalImageKey) {
      await this.storage.delete(project.originalImageKey).catch(() => {});
    }
    if (project.thumbnailKey) {
      await this.storage.delete(project.thumbnailKey).catch(() => {});
    }

    await this.prisma.project.delete({ where: { id } });
    return { deleted: true };
  }

  async generateUploadUrl(id: string, organizationId: string, dto: UploadUrlDto) {
    await this.assertOwnership(id, organizationId);
    this.imageProcessing.validateUpload(dto.contentType, dto.fileSize);

    const key = this.storage.generateKey(`originals/${id}`, dto.filename);
    const uploadUrl = await this.storage.generateUploadUrl(key, dto.contentType);

    return { uploadUrl, key };
  }

  async confirmUpload(id: string, organizationId: string, dto: ConfirmUploadDto) {
    await this.assertOwnership(id, organizationId);

    await this.prisma.project.update({
      where: { id },
      data: { originalImageKey: dto.key },
    });

    await this.thumbnailQueue.add(
      THUMBNAIL_JOB,
      { projectId: id, imageKey: dto.key },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        jobId: `thumbnail-${id}`,
        removeOnComplete: true,
      },
    );

    return { confirmed: true };
  }

  private async assertOwnership(id: string, organizationId: string) {
    const project = await this.prisma.project.findUnique({ where: { id } });
    if (!project) throw new NotFoundException('Project not found');
    if (project.organizationId !== organizationId) throw new ForbiddenException();
    return project;
  }
}
