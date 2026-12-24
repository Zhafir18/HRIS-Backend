import { IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { EmployeeListQueryDto } from 'src/common/list-filter';
import { AttendanceStatus, WorkMode } from 'src/entity/attendance.entity';

/** Dates may be WIB dates or full timestamps. */
export class AttendanceListQueryDto extends EmployeeListQueryDto {
  @IsString()
  @IsOptional()
  username?: string;

  @IsUUID()
  @IsOptional()
  userId?: string;

  @IsUUID()
  @IsOptional()
  user_id?: string;

  @IsEnum(AttendanceStatus)
  @IsOptional()
  status?: AttendanceStatus;

  @IsEnum(WorkMode)
  @IsOptional()
  work_mode?: WorkMode;

  @IsString()
  @IsOptional()
  startDate?: string;

  @IsString()
  @IsOptional()
  endDate?: string;

  @IsString()
  @IsOptional()
  date?: string;
}
