import { Test, TestingModule } from '@nestjs/testing';
import { VersionsService } from './versions.service';
import { PrismaService } from '../prisma/prisma.service';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

const mockProject = {
  id: 'proj-1',
  organizationId: 'org-1',
  name: 'Test',
  originalImageKey: 'key',
  thumbnailKey: null,
  currentVersionId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockVersion = {
  id: 'ver-1',
  projectId: 'proj-1',
  configuration: { brightness: 1.2 },
  label: null,
  createdAt: new Date(),
  createdById: 'user-1',
};

describe('VersionsService', () => {
  let service: VersionsService;
  let prisma: jest.Mocked<PrismaService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VersionsService,
        {
          provide: PrismaService,
          useValue: {
            project: { findUnique: jest.fn(), update: jest.fn() },
            projectVersion: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
          },
        },
      ],
    }).compile();

    service = module.get(VersionsService);
    prisma = module.get(PrismaService) as jest.Mocked<PrismaService>;
  });

  describe('tenant authorization', () => {
    it('throws ForbiddenException if org does not match', async () => {
      (prisma.project.findUnique as jest.Mock).mockResolvedValue({
        ...mockProject,
        organizationId: 'org-other',
      });

      await expect(service.findAll('proj-1', 'org-1')).rejects.toThrow(ForbiddenException);
    });

    it('throws NotFoundException for unknown project', async () => {
      (prisma.project.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(service.findAll('proj-1', 'org-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('version restoration', () => {
    it('creates a new version from the source configuration', async () => {
      (prisma.project.findUnique as jest.Mock).mockResolvedValue(mockProject);
      (prisma.projectVersion.findUnique as jest.Mock).mockResolvedValue(mockVersion);
      const newVersion = { ...mockVersion, id: 'ver-2', label: 'Restored from ver-1' };
      (prisma.projectVersion.create as jest.Mock).mockResolvedValue(newVersion);
      (prisma.project.update as jest.Mock).mockResolvedValue({});

      const result = await service.restore('proj-1', 'ver-1', 'org-1', 'user-1');

      expect(prisma.projectVersion.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            configuration: mockVersion.configuration,
            projectId: 'proj-1',
          }),
        }),
      );
      expect(result.id).toBe('ver-2');
    });

    it('throws NotFoundException if version belongs to a different project', async () => {
      (prisma.project.findUnique as jest.Mock).mockResolvedValue(mockProject);
      (prisma.projectVersion.findUnique as jest.Mock).mockResolvedValue({
        ...mockVersion,
        projectId: 'proj-other',
      });

      await expect(service.restore('proj-1', 'ver-1', 'org-1', 'user-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
