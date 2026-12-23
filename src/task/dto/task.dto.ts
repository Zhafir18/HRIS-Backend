import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { TaskPriority, TaskStatus } from 'src/entity/task.entity';
import { MAX_ATTACHMENT_BASE64_LENGTH } from '../attachment-file';

const trim = ({ value }) => (typeof value === 'string' ? value.trim() : value);
// Postgres returns lowercase UUIDs; the service compares them as strings.
const lowercase = ({ value }) => (typeof value === 'string' ? value.toLowerCase() : value);

export class SaveTaskDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @Transform(lowercase)
  @IsUUID()
  assignee_id: string;

  @IsEnum(TaskPriority)
  @IsOptional()
  priority?: TaskPriority;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  @IsOptional()
  due_date?: string;
}

export class UpdateTaskStatusDto {
  @IsEnum(TaskStatus)
  status: TaskStatus;
}

export class CreateTaskCommentDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  body: string;
}

export class CreateTaskAttachmentDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  @Matches(/^[^\x00-\x1f]*$/)
  file_name: string;

  // The extra length leaves room for the data URL prefix; the exact size is checked later.
  @IsString()
  @MaxLength(MAX_ATTACHMENT_BASE64_LENGTH + 200, { message: 'File is larger than 3 MB' })
  data: string;
}

export class TaskBoardQueryDto {
  @Transform(lowercase)
  @IsUUID()
  @IsOptional()
  departmentId?: string;

  @Transform(lowercase)
  @IsUUID()
  @IsOptional()
  assigneeId?: string;
}
