import 'reflect-metadata';
import {
  IsString,
  IsNumber,
  IsOptional,
  MaxLength,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CheckOutDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  location?: string;

  // Bisa berupa nama file (PHOTO_STORAGE=disk) atau data URL base64
  // (PHOTO_STORAGE=database). Opsional: checkout tidak wajib foto.
  @IsOptional()
  @IsString()
  face_recognition?: string;
}