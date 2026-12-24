import { Module } from '@nestjs/common';
import { CorrectionModule } from 'src/correction/correction.module';
import { LeaveModule } from 'src/leave/leave.module';
import { OvertimeModule } from 'src/overtime/overtime.module';
import { RequestInboxController } from './request-inbox.controller';
import { RequestInboxService } from './request-inbox.service';

@Module({
  imports: [LeaveModule, CorrectionModule, OvertimeModule],
  controllers: [RequestInboxController],
  providers: [RequestInboxService],
})
export class RequestInboxModule {}
