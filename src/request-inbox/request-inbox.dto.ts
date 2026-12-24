import { IsIn, IsOptional, IsString } from 'class-validator';
import { PageQueryDto } from 'src/common/pagination.dto';
import { Trim } from 'src/common/trim.decorator';

export const REQUEST_KINDS = ['leave', 'corrections', 'overtime'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

export class RequestInboxQueryDto extends PageQueryDto {
  /** mine: this Admin has to decide; heads: a department head should, and still has time to. */
  @IsIn(['mine', 'heads'])
  @IsOptional()
  scope: 'mine' | 'heads' = 'mine';

  @IsIn(REQUEST_KINDS)
  @IsOptional()
  kind?: RequestKind;

  /** Part of the name or email address. */
  @Trim()
  @IsString()
  @IsOptional()
  search?: string;
}
