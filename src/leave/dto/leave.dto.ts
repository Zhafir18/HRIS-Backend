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
import { DatedListQueryDto, EmployeeListQueryDto } from 'src/common/list-filter';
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

  /** The status the decider saw. If it has changed meanwhile, nothing is decided. */
  @IsEnum(LeaveStatus)
  @IsOptional()
  expected_status?: LeaveStatus;
}

/** from and to select leave that has at least one day in the period. */
export class LeaveListQueryDto extends DatedListQueryDto {
  @IsEnum(LeaveStatus)
  @IsOptional()
  status?: LeaveStatus;

  @IsEnum(LeaveType)
  @IsOptional()
  type?: LeaveType;
}

export class AllowanceListQueryDto extends EmployeeListQueryDto {}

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
