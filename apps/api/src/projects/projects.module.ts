import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { THUMBNAIL_QUEUE } from '../image-processing/queues';

@Module({
  imports: [BullModule.registerQueue({ name: THUMBNAIL_QUEUE })],
  controllers: [ProjectsController],
  providers: [ProjectsService],
})
export class ProjectsModule {}
