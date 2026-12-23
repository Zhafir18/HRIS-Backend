import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { LeaveType, LeaveStatus } from 'src/entity/leave-request.entity';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class LeavePeriodDto {
  @Matches(DATE_ONLY, { message: 'start_date must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  start_date: string;

  @Matches(DATE_ONLY, { message: 'end_date must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  end_date: string;

  @IsEnum(LeaveType)
  type: LeaveType;
}

export class CreateLeaveRequestDto extends LeavePeriodDto {
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class UpdateLeaveStatusDto {
  @IsIn([LeaveStatus.APPROVED, LeaveStatus.REJECTED])
  status: LeaveStatus;

  @IsString()
  @IsOptional()
  admin_notes?: string;
}

class PageQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit: number = 10;
}

export class LeaveListQueryDto extends PageQueryDto {
  @IsEnum(LeaveStatus)
  @IsOptional()
  status?: LeaveStatus;
}

export class AllowanceListQueryDto extends PageQueryDto {
  @IsString()
  @IsOptional()
  search?: string;
}

export class UpdateAllowanceDto {
  @IsInt()
  @Min(0)
  @Max(365)
  quota: number;

  @IsInt()
  @Min(-365)
  @Max(365)
  adjustment: number;
}

export class SaveHolidayDto {
  @Matches(DATE_ONLY, { message: 'date must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  date: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
}
