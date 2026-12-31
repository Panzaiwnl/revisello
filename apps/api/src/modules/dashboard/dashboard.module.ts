import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [MediaModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
