import { IsEmail } from 'class-validator';
import { Trim } from 'src/common/trim.decorator';

export class ForgotPasswordDto {
  @Trim()
  @IsEmail()
  email: string;
}
