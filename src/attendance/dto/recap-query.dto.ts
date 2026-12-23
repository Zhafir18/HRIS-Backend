import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';

export class RecapQueryDto {
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/, { message: 'month must be YYYY-MM' })
  month: string;

  @IsUUID()
  @IsOptional()
  department_id?: string;

  /** Only the department the signed-in user leads, also for an Admin. */
  @IsIn(['team'])
  @IsOptional()
  scope?: 'team';
}
