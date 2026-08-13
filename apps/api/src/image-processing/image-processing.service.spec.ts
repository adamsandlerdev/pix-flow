import { ImageProcessingService } from './image-processing.service';
import { BadRequestException } from '@nestjs/common';

describe('ImageProcessingService', () => {
  let service: ImageProcessingService;

  beforeEach(() => {
    service = new ImageProcessingService();
  });

  describe('validateUpload', () => {
    it('accepts JPEG', () => {
      expect(() => service.validateUpload('image/jpeg', 1024)).not.toThrow();
    });

    it('accepts PNG', () => {
      expect(() => service.validateUpload('image/png', 1024)).not.toThrow();
    });

    it('accepts WebP', () => {
      expect(() => service.validateUpload('image/webp', 1024)).not.toThrow();
    });

    it('rejects unsupported type', () => {
      expect(() => service.validateUpload('image/gif', 1024)).toThrow(BadRequestException);
    });

    it('rejects file exceeding 10 MB', () => {
      expect(() => service.validateUpload('image/jpeg', 11 * 1024 * 1024)).toThrow(BadRequestException);
    });

    it('rejects exactly over the limit', () => {
      expect(() =>
        service.validateUpload('image/jpeg', 10 * 1024 * 1024 + 1),
      ).toThrow(BadRequestException);
    });
  });
});
