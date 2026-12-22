import {
  IsString,
  IsNumber,
  IsNotEmpty,
  IsOptional,
  MaxLength,
  Min,
  Max,
} from 'class-validator';

export class CheckInDto {
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number;

  @IsString()
  @MaxLength(100)
  location: string;

  // Bisa berupa nama file (PHOTO_STORAGE=disk) atau data URL base64
  // (PHOTO_STORAGE=database), jadi ukuran dibatasi di AttendanceService.
  @IsString()
  @IsNotEmpty()
  face_recognition: string;
}
