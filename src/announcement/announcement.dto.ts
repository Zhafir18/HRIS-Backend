import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { Trim } from 'src/common/trim.decorator';

export class CreateAnnouncementDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  body: string;

  /** Left out or null: everyone. */
  @IsUUID()
  @IsOptional()
  department_id?: string | null;
}
