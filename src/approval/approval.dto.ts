import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PageQueryDto } from 'src/common/pagination.dto';
import { RequestStatus } from './approval-request.entity';

export class RequestListQueryDto extends PageQueryDto {
  @IsEnum(RequestStatus)
  @IsOptional()
  status?: RequestStatus;
}

export class DecideRequestDto {
  @IsIn([RequestStatus.APPROVED, RequestStatus.REJECTED])
  status: RequestStatus.APPROVED | RequestStatus.REJECTED;

  @IsString()
  @MaxLength(500)
  @IsOptional()
  review_notes?: string;
}
