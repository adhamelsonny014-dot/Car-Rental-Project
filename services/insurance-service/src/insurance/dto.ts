import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ADDON_CODES, AddonCode, parseCodes } from './rules';

/** DTO (NestJS building block): GET /insurance/quote?codes=CDW,GPS&days=3. */
export class QuoteQuery {
  @ApiProperty({ example: 'CDW,GPS', description: 'comma separated add-on codes' })
  @Transform(({ value }) => parseCodes(value ?? ''))
  @IsArray() @ArrayMinSize(1, { message: 'pick at least one add-on' }) @ArrayMaxSize(ADDON_CODES.length)
  @IsIn(ADDON_CODES, { each: true, message: `codes must be among ${ADDON_CODES.join(', ')}` })
  codes: AddonCode[];

  @ApiProperty({ example: 3 }) @Type(() => Number) @IsInt() @Min(1) @Max(60)
  days: number;
}

/** POST /insurance/attach { bookingId, codes[] }. */
export class AttachDto {
  @ApiProperty({ example: '6750f0c2a1b2c3d4e5f60718' }) @IsMongoId()
  bookingId: string;

  @ApiProperty({ example: ['CDW', 'GPS'], enum: ADDON_CODES, isArray: true })
  @Transform(({ value }) => (Array.isArray(value) ? parseCodes(value) : value))
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(ADDON_CODES.length)
  @IsIn(ADDON_CODES, { each: true, message: `codes must be among ${ADDON_CODES.join(', ')}` })
  codes: AddonCode[];
}

/** PATCH /insurance/addons/:code (staff/admin): change a price or text. */
export class UpdateAddonDto {
  @ApiPropertyOptional({ example: 160 }) @IsOptional() @IsInt() @Min(0) @Max(100_000)
  pricePerDay?: number;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80)
  name?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300)
  description?: string;
}
