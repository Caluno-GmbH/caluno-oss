import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { MetricService } from './metric.service';

@Module({
  imports: [DatabaseModule],
  providers: [MetricService],
  exports: [MetricService],
})
export class MetricModule {}
