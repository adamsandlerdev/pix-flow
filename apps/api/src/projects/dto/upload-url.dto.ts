import { IsString, IsIn, IsNumber, Max } from 'class-validator';

export class UploadUrlDto {
  @IsString()
  @IsIn(['image/jpeg', 'image/png', 'image/webp'])
  contentType: string;

  @IsNumber()
  @Max(10 * 1024 * 1024)
  fileSize: number;

  @IsString()
  filename: string;
}
