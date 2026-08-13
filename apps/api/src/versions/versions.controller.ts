import { Controller, Get, Post, Param, Body } from '@nestjs/common';
import { VersionsService } from './versions.service';
import { CreateVersionDto } from './dto/create-version.dto';
import { CurrentUser, AuthenticatedUser } from '../common/decorators/current-user.decorator';

@Controller('projects/:projectId/versions')
export class VersionsController {
  constructor(private readonly versionsService: VersionsService) {}

  @Get()
  findAll(@CurrentUser() user: AuthenticatedUser, @Param('projectId') projectId: string) {
    return this.versionsService.findAll(projectId, user.organizationId);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Body() dto: CreateVersionDto,
  ) {
    return this.versionsService.create(projectId, user.organizationId, user.sub, dto);
  }

  @Post(':versionId/restore')
  restore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
  ) {
    return this.versionsService.restore(projectId, versionId, user.organizationId, user.sub);
  }
}
