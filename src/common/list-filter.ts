import { IsDateString, IsOptional, IsString, IsUUID, Matches } from 'class-validator';
import { Between, FindOptionsWhere, ILike, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import type { Users } from 'src/entity/users.entity';
import { containsPattern } from './like';
import { PageQueryDto } from './pagination.dto';
import { Trim } from './trim.decorator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A page of something that belongs to employees. */
export class EmployeeListQueryDto extends PageQueryDto {
  /** Part of the name or email address. */
  @Trim()
  @IsString()
  @IsOptional()
  search?: string;

  /** Only for an Admin: a head always sees their own department. */
  @IsUUID()
  @IsOptional()
  department_id?: string;
}

/** The same with a period of WIB dates; either end may be left out. */
export class DatedListQueryDto extends EmployeeListQueryDto {
  @Matches(DATE_ONLY, { message: 'from must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  @IsOptional()
  from?: string;

  @Matches(DATE_ONLY, { message: 'to must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  @IsOptional()
  to?: string;
}

/** The conditions for a searched employee, as alternatives. */
export function searchedUsers(search?: string): FindOptionsWhere<Users>[] {
  if (!search) return [{}];
  const pattern = ILike(containsPattern(search));
  return [{ username: pattern }, { email: pattern }];
}

/** Condition for a date column, or undefined when there is no period. */
export function inPeriod(from?: string, to?: string) {
  if (from && to) return Between(from, to);
  if (from) return MoreThanOrEqual(from);
  return to ? LessThanOrEqual(to) : undefined;
}
