import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVersionDto } from './dto/create-version.dto';

@Injectable()
export class VersionsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(projectId: string, organizationId: string) {
    await this.assertProjectOwnership(projectId, organizationId);

    return this.prisma.projectVersion.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });
  }

  async create(projectId: string, organizationId: string, userId: string, dto: CreateVersionDto) {
    await this.assertProjectOwnership(projectId, organizationId);

    const version = await this.prisma.projectVersion.create({
      data: {
        projectId,
        configuration: dto.configuration as object,
        label: dto.label,
        createdById: userId,
      },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });

    await this.prisma.project.update({
      where: { id: projectId },
      data: { currentVersionId: version.id },
    });

    return version;
  }

  async restore(projectId: string, versionId: string, organizationId: string, userId: string) {
    await this.assertProjectOwnership(projectId, organizationId);

    const source = await this.prisma.projectVersion.findUnique({ where: { id: versionId } });
    if (!source || source.projectId !== projectId) throw new NotFoundException('Version not found');

    const newVersion = await this.prisma.projectVersion.create({
      data: {
        projectId,
        configuration: source.configuration as object,
        label: `Restored from ${source.label || source.id.slice(0, 8)}`,
        createdById: userId,
      },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });

    await this.prisma.project.update({
      where: { id: projectId },
      data: { currentVersionId: newVersion.id },
    });

    return newVersion;
  }

  private async assertProjectOwnership(projectId: string, organizationId: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException('Project not found');
    if (project.organizationId !== organizationId) throw new ForbiddenException();
    return project;
  }
}
