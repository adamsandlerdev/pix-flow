import { Injectable, BadRequestException } from '@nestjs/common';
import sharp = require('sharp');

export interface EditConfiguration {
  crop?: { x: number; y: number; width: number; height: number };
  rotate?: number;
  resize?: { width: number; height: number };
  brightness?: number;
  contrast?: number;
  saturation?: number;
  grayscale?: boolean;
}

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

@Injectable()
export class ImageProcessingService {
  validateUpload(mimeType: string, size: number) {
    if (!ALLOWED_TYPES.includes(mimeType)) {
      throw new BadRequestException('Only JPEG, PNG, and WebP images are allowed');
    }
    if (size > MAX_FILE_SIZE) {
      throw new BadRequestException('File size must not exceed 10 MB');
    }
  }

  async processImage(inputBuffer: Buffer, config: EditConfiguration): Promise<Buffer> {
    let pipeline = sharp(inputBuffer);

    if (config.rotate) {
      pipeline = pipeline.rotate(config.rotate);
    }

    if (config.crop) {
      pipeline = pipeline.extract({
        left: Math.round(config.crop.x),
        top: Math.round(config.crop.y),
        width: Math.round(config.crop.width),
        height: Math.round(config.crop.height),
      });
    }

    if (config.resize) {
      pipeline = pipeline.resize(Math.round(config.resize.width), Math.round(config.resize.height), {
        fit: 'fill',
      });
    }

    const modulate: { brightness?: number; saturation?: number; hue?: number } = {};
    if (config.brightness !== undefined && config.brightness !== 1) {
      modulate.brightness = config.brightness;
    }
    if (config.saturation !== undefined && config.saturation !== 1) {
      modulate.saturation = config.saturation;
    }
    if (Object.keys(modulate).length > 0) {
      pipeline = pipeline.modulate(modulate);
    }

    if (config.contrast !== undefined && config.contrast !== 1) {
      // linear(a, b): output = a * input + b (values normalized 0–1)
      // midpoint-preserved contrast: a=contrast, b=(1-contrast)*0.5
      pipeline = pipeline.linear(config.contrast, (1 - config.contrast) * 0.5 * 255);
    }

    if (config.grayscale) {
      pipeline = pipeline.grayscale();
    }

    return pipeline.toBuffer();
  }

  async generateThumbnail(inputBuffer: Buffer): Promise<Buffer> {
    return sharp(inputBuffer)
      .resize(400, 300, { fit: 'cover' })
      .jpeg({ quality: 80 })
      .toBuffer();
  }

  async getMetadata(buffer: Buffer) {
    return sharp(buffer).metadata();
  }
}
