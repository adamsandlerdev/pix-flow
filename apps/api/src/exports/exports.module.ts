import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ExportsController } from './exports.controller';
import { ExportsService } from './exports.service';
import { EXPORT_QUEUE } from '../image-processing/queues';

@Module({
  imports: [BullModule.registerQueue({ name: EXPORT_QUEUE })],
  controllers: [ExportsController],
  providers: [ExportsService],
})
export class ExportsModule {}
