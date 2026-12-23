import { IsInt, Max, Min } from 'class-validator';
import { IsClockTime, IsDay } from 'src/common/day.decorator';

export class SaveWorkScheduleDto {
  @IsDay()
  effective_from: string;

  @IsClockTime()
  start_time: string;

  @IsClockTime()
  end_time: string;

  @IsInt()
  @Min(0)
  @Max(120)
  grace_minutes: number;
}
