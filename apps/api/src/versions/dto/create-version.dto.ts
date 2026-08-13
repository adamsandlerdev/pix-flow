import { IsObject, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class CropDto {
  x: number;
  y: number;
  width: number;
  height: number;
}

class ResizeDto {
  width: number;
  height: number;
}

export class EditConfigDto {
  @IsOptional()
  crop?: CropDto;

  @IsOptional()
  rotate?: number;

  @IsOptional()
  resize?: ResizeDto;

  @IsOptional()
  brightness?: number;

  @IsOptional()
  contrast?: number;

  @IsOptional()
  saturation?: number;

  @IsOptional()
  grayscale?: boolean;
}

export class CreateVersionDto {
  @IsObject()
  @ValidateNested()
  @Type(() => EditConfigDto)
  configuration: EditConfigDto;

  @IsOptional()
  @IsString()
  label?: string;
}
