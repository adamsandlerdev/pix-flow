import { Controller, Get, Post, Param, Body } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ExportsService } from './exports.service';
import { CreateExportDto } from './dto/create-export.dto';
import { CurrentUser, AuthenticatedUser } from '../common/decorators/current-user.decorator';

@Controller()
export class ExportsController {
  constructor(private readonly exportsService: ExportsService) {}

  @Post('projects/:projectId/exports')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  createExport(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Body() dto: CreateExportDto,
  ) {
    return this.exportsService.createExport(projectId, user.organizationId, dto);
  }

  @Get('exports/:id')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.exportsService.findOne(id, user.organizationId);
  }

  @Get('exports/:id/download-url')
  getDownloadUrl(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.exportsService.getDownloadUrl(id, user.organizationId);
  }
}
