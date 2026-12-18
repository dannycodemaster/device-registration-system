import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AccountType } from './user.types.js';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function trimOptionalString({ value }: { value: unknown }): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  return value.trim() || undefined;
}

export class RegisterUserDto {
  @IsEnum(AccountType)
  accountType!: AccountType;

  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @Transform(trimString)
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @MaxLength(150)
  organizationName?: string;

  @Transform(trimOptionalString)
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9\s().-]{7,32}$/, {
    message: 'Phone number must be a valid phone number.',
  })
  phone?: string;
}

export class LoginUserDto {
  @Transform(trimString)
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}
