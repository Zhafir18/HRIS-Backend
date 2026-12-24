import { IsNotEmpty, IsNumber, IsString, Max, MaxLength, Min } from 'class-validator';
import { IsClockTime, IsDay } from 'src/common/day.decorator';
import { MayBeLeftOut } from 'src/common/may-be-left-out.decorator';
import { Trim } from 'src/common/trim.decorator';

export class CreateOvertimeDto {
  @IsDay()
  date: string;

  @IsClockTime()
  start_time: string;

  @IsClockTime()
  end_time: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}

export class PayrollSettingsDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9_999_999_999)
  overtime_rate: number;

  @MayBeLeftOut()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9_999_999_999)
  health_wage_cap?: number;

  @MayBeLeftOut()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9_999_999_999)
  pension_wage_cap?: number;

  @MayBeLeftOut()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10)
  jkk_rate?: number;
}
