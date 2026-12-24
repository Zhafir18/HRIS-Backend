import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { IsDay } from 'src/common/day.decorator';
import { MAX_AMOUNT } from 'src/common/decimal';
import { MayBeLeftOut } from 'src/common/may-be-left-out.decorator';
import { TrimToNull } from 'src/common/trim.decorator';
import { ContractType, TaxStatus } from 'src/entity/employee-profile.entity';

/** What people keep up to date themselves. A field left out keeps its value; null clears it. */
export class UpdateMyProfileDto {
  @TrimToNull()
  @IsString()
  @MaxLength(30)
  @IsOptional()
  phone?: string | null;

  @TrimToNull()
  @IsString()
  @MaxLength(100)
  @IsOptional()
  emergency_name?: string | null;

  @TrimToNull()
  @IsString()
  @MaxLength(30)
  @IsOptional()
  emergency_phone?: string | null;
}

/** Admin only. */
export class UpdateProfileDto extends UpdateMyProfileDto {
  @TrimToNull()
  @IsString()
  @MaxLength(100)
  @IsOptional()
  position?: string | null;

  @TrimToNull()
  @IsDay()
  @IsOptional()
  join_date?: string | null;

  @TrimToNull()
  @IsEnum(ContractType)
  @IsOptional()
  contract_type?: ContractType | null;

  @TrimToNull()
  @IsDay()
  @IsOptional()
  contract_end?: string | null;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_AMOUNT)
  @IsOptional()
  base_salary?: number | null;

  @TrimToNull()
  @IsEnum(TaxStatus)
  @IsOptional()
  tax_status?: TaxStatus | null;

  @MayBeLeftOut()
  @IsBoolean()
  bpjs_health?: boolean;

  @MayBeLeftOut()
  @IsBoolean()
  bpjs_employment?: boolean;

  @MayBeLeftOut()
  @IsBoolean()
  bpjs_pension?: boolean;
}
