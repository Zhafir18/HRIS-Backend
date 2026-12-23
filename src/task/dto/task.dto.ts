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

const trim = ({ value }) => (typeof value === 'string' ? value.trim() : value);

export class SaveTaskDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsUUID()
  assignee_id: string;

  @IsEnum(TaskPriority)
  @IsOptional()
  priority?: TaskPriority;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString()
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

export class TaskBoardQueryDto {
  @IsUUID()
  @IsOptional()
  departmentId?: string;

  @IsUUID()
  @IsOptional()
  assigneeId?: string;
}
