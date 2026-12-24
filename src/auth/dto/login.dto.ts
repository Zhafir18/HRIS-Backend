import { IsEmail, IsString, MinLength } from 'class-validator';
import { Trim } from 'src/common/trim.decorator';

export class LoginDto {
  @Trim()
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;
}
