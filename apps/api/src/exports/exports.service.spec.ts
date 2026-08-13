import { Test, TestingModule } from '@nestjs/testing';
import { ExportsService } from './exports.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { getQueueToken } from '@nestjs/bullmq';
import { EXPORT_QUEUE } from '../image-processing/queues';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';

describe('ExportsService', () => {
  let service: ExportsService;
  let prisma: jest.Mocked<any>;
  let queue: jest.Mocked<any>;

  const org1 = 'org-1';
  const org2 = 'org-2';
  const projectId = 'proj-1';

  const mockProject = {
    id: projectId,
    organizationId: org1,
    originalImageKey: 'originals/proj-1/img.jpg',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExportsService,
        {
          provide: PrismaService,
          useValue: {
            project: { findUnique: jest.fn() },
            projectVersion: { findUnique: jest.fn() },
            exportJob: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
          },
        },
        {
          provide: StorageService,
          useValue: { generateDownloadUrl: jest.fn().mockResolvedValue('https://example.com/file') },
        },
        {
          provide: getQueueToken(EXPORT_QUEUE),
          useValue: { add: jest.fn().mockResolvedValue({ id: 'job-123' }) },
        },
      ],
    }).compile();

    service = module.get(ExportsService);
    prisma = module.get(PrismaService);
    queue = module.get(getQueueToken(EXPORT_QUEUE));
  });

  describe('tenant authorization', () => {
    it('throws ForbiddenException when org-2 accesses org-1 export', async () => {
      const exportRecord = {
        id: 'exp-1',
        projectId,
        status: 'COMPLETED',
        outputKey: 'exports/exp-1/result.jpg',
        project: { organizationId: org1 },
      };
      (prisma.exportJob.findUnique as jest.Mock).mockResolvedValue(exportRecord);

      await expect(service.findOne('exp-1', org2)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('export idempotency', () => {
    it('queues a new job with unique jobId per export', async () => {
      (prisma.project.findUnique as jest.Mock).mockResolvedValue(mockProject);
      (prisma.projectVersion.findUnique as jest.Mock).mockResolvedValue({
        id: 'ver-1',
        projectId,
      });
      (prisma.exportJob.create as jest.Mock).mockResolvedValue({ id: 'exp-1', status: 'QUEUED' });
      (prisma.exportJob.update as jest.Mock).mockResolvedValue({});

      await service.createExport(projectId, org1, { versionId: 'ver-1' });

      expect(queue.add).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ exportJobId: 'exp-1' }),
        expect.objectContaining({ jobId: 'export-exp-1' }),
      );
    });
  });

  describe('download URL', () => {
    it('throws BadRequestException if export not completed', async () => {
      (prisma.exportJob.findUnique as jest.Mock).mockResolvedValue({
        id: 'exp-1',
        status: 'PROCESSING',
        outputKey: null,
        project: { organizationId: org1 },
      });

      await expect(service.getDownloadUrl('exp-1', org1)).rejects.toThrow(BadRequestException);
    });
  });
});
