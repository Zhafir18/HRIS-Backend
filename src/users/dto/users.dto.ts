import { IsString, IsEmail, IsOptional, IsUUID, MinLength } from 'class-validator';

// Body registrasi publik. Role dan departemen sengaja tidak ada di sini.
export class RegisterDto {
  @IsString()
  username: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;
}

// Hanya untuk POST /users (khusus Admin).
export class CreateUserDto extends RegisterDto {
  @IsUUID()
  @IsOptional()
  role_id?: string;

  @IsUUID()
  @IsOptional()
  department_id?: string;
}

export class UpdateUserDto {
  @IsString()
  @IsOptional()
  username?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @MinLength(6)
  @IsOptional()
  password?: string;

  @IsUUID()
  @IsOptional()
  role_id?: string;

  @IsUUID()
  @IsOptional()
  department_id?: string;
}
