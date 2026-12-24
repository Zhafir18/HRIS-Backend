import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  Equals,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { MAX_AMOUNT } from 'src/common/decimal';
import { EmployeeListQueryDto } from 'src/common/list-filter';
import { Trim } from 'src/common/trim.decorator';
import { SalaryItemKind, SalaryItemType, SalaryStatus } from '../../entity/salary.entity';

export class SalaryMonthDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month: number;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2099)
  year: number;
}

/** Everything but the page is only for an Admin. */
export class SalaryListQueryDto extends EmployeeListQueryDto {
  @IsUUID()
  @IsOptional()
  userId?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  @IsOptional()
  month?: number;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2099)
  @IsOptional()
  year?: number;

  @IsEnum(SalaryStatus)
  @IsOptional()
  status?: SalaryStatus;
}

export class SalaryDraftQueryDto extends SalaryMonthDto {
  @IsUUID()
  user_id: string;
}

export class SalaryItemDto {
  @IsEnum(SalaryItemType)
  type: SalaryItemType;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  label: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_AMOUNT)
  amount: number;

  /** Marks a deduction that lowers the taxed income. The other kinds are made by the server. */
  @IsOptional()
  @Equals(SalaryItemKind.ATTENDANCE)
  kind?: SalaryItemKind.ATTENDANCE;
}

/** Older clients send only the net `amount`; now it is a base salary with lines. */
const hasLines = ({ amount, base_salary, items }: CreateSalaryDto) =>
  amount === undefined || base_salary !== undefined || items !== undefined;

export class CreateSalaryDto {
  @IsUUID()
  user_id: string;

  @ValidateIf((slip) => !hasLines(slip))
  @IsNumber()
  @Max(MAX_AMOUNT)
  amount?: number;

  @ValidateIf(hasLines)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_AMOUNT)
  base_salary?: number;

  @ValidateIf(hasLines)
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => SalaryItemDto)
  items?: SalaryItemDto[];

  @IsInt()
  @Min(1)
  @Max(12)
  month: number;

  @IsInt()
  @Min(2000)
  @Max(2099)
  year: number;

  @IsOptional()
  @IsEnum(SalaryStatus)
  status?: SalaryStatus;

  /** Let the server add the BPJS and PPh 21 lines. */
  @IsOptional()
  @IsBoolean()
  auto_statutory?: boolean;

  /** The last slip of someone who leaves: PPh 21 is settled for the year. */
  @IsOptional()
  @IsBoolean()
  is_final?: boolean;

  /** The net pay the Admin saw. Another result is refused instead of saved. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  expected_net?: number;

  /** The PPh 21 the Admin saw; null when there was none. It does not show in the net. */
  @IsOptional()
  @IsInt()
  expected_tax?: number | null;
}

export class PreviewSalaryDto extends SalaryDraftQueryDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_AMOUNT)
  base_salary: number;

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => SalaryItemDto)
  items: SalaryItemDto[];

  @IsOptional()
  @IsBoolean()
  is_final?: boolean;
}

export class BulkDraftQueryDto extends SalaryMonthDto {
  @IsOptional()
  @IsUUID()
  department_id?: string;
}

export class BulkRowDto {
  @IsUUID()
  user_id: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  expected_net: number;

  @ValidateIf((_, value) => value !== null)
  @IsInt()
  expected_tax: number | null;
}

export class CreateBulkSalaryDto extends SalaryMonthDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(25)
  @ArrayUnique((row: BulkRowDto) => row.user_id)
  @ValidateNested({ each: true })
  @Type(() => BulkRowDto)
  rows: BulkRowDto[];
}

export class UpdateSalaryStatusDto {
  @IsEnum(SalaryStatus)
  status: SalaryStatus;
}
