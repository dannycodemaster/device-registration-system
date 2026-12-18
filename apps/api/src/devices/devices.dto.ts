import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { DeviceType } from './device.types.js';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function trimOptionalString({ value }: { value: unknown }): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  return value.trim() || undefined;
}

export class CreateDeviceDto {
  @IsEnum(DeviceType)
  type!: DeviceType;

  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  brand!: string;

  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  model!: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @Matches(/^\d{15}$/, { message: 'IMEI must contain exactly 15 digits.' })
  imei?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @Matches(/^\d{15}$/, { message: 'IMEI 2 must contain exactly 15 digits.' })
  imei2?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  serialNumber?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  assetTag?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @Matches(
    /^(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/,
    { message: 'MAC address must contain six hexadecimal pairs.' },
  )
  macAddress?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  biosUuid?: string;

  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  ownerName!: string;

  @Transform(trimString)
  @IsEmail()
  @MaxLength(255)
  ownerEmail!: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9\s().-]{7,32}$/, {
    message: 'Owner phone number must be a valid phone number.',
  })
  ownerPhone?: string;

  @IsDateString({ strict: true, strictSeparator: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Registration date must be a calendar date in YYYY-MM-DD format.',
  })
  registeredAt!: string;
}
