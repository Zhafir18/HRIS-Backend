import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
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
import { Trim } from 'src/common/trim.decorator';
import { SalaryItemType, SalaryStatus } from '../../entity/salary.entity';

export class SalaryDraftQueryDto {
  @IsUUID()
  user_id: string;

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
}

export class UpdateSalaryStatusDto {
  @IsEnum(SalaryStatus)
  status: SalaryStatus;
}
