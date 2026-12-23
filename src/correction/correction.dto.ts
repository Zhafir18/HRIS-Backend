import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { IsClockTime, IsDay } from 'src/common/day.decorator';
import { Trim } from 'src/common/trim.decorator';
import { WorkMode } from 'src/entity/attendance.entity';

export class CreateCorrectionDto {
  @IsDay()
  date: string;

  @IsClockTime()
  check_in: string;

  @IsClockTime()
  check_out: string;

  @IsEnum(WorkMode)
  work_mode: WorkMode;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}
