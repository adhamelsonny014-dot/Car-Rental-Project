import { PaginationQueryDto, Role } from '@app/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SignupDto {
  @ApiProperty({ example: 'sara@example.com' }) @IsEmail() @MaxLength(254)
  email: string;

  @ApiProperty({ example: 'Passw0rd!', minLength: 8 }) @IsString() @MinLength(8) @MaxLength(72)
  password: string;

  @ApiProperty({ example: 'Sara Ali' }) @IsString() @MinLength(2) @MaxLength(100)
  name: string;
}

export class LoginDto {
  @ApiProperty({ example: 'sara@example.com' }) @IsEmail()
  email: string;

  @ApiProperty({ example: 'Passw0rd!' }) @IsString() @MinLength(1) @MaxLength(72)
  password: string;
}

export class RefreshDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200)
  refreshToken: string;
}

export class ChangePasswordDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(72)
  currentPassword: string;

  @ApiProperty({ minLength: 8 }) @IsString() @MinLength(8) @MaxLength(72)
  newPassword: string;
}

export class ListUsersQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Name or email contains' }) @IsOptional() @IsString() @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: Role }) @IsOptional() @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({ enum: ['active', 'disabled'] }) @IsOptional() @IsIn(['active', 'disabled'])
  status?: 'active' | 'disabled';
}

export class SetRoleDto {
  @ApiProperty({ enum: Role }) @IsEnum(Role)
  role: Role;
}

export class SetStatusDto {
  @ApiProperty({ enum: ['active', 'disabled'] }) @IsIn(['active', 'disabled'])
  status: 'active' | 'disabled';
}
