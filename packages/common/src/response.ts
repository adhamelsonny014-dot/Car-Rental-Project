import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export interface PageMeta { page: number; limit: number; total: number; totalPages: number }
export interface ApiSuccess<T> { success: true; data: T; meta?: PageMeta }
export interface ApiError {
  success: false;
  error: { code: string; message: string; details?: unknown };
  path: string;
  timestamp: string;
}

/** `@Query() q: PaginationQueryDto` gives ?page=1&limit=20 with validation. */
export class PaginationQueryDto {
  @Type(() => Number) @IsInt() @Min(1) @IsOptional()
  page: number = 1;

  @Type(() => Number) @IsInt() @Min(1) @Max(100) @IsOptional()
  limit: number = 20;

  get skip() {
    return (this.page - 1) * this.limit;
  }
}

/** Return `Paginated.of(items, total, q)`; the response interceptor puts `meta` beside `data`. */
export class Paginated<T> {
  constructor(public items: T[], public meta: PageMeta) {}
  static of<T>(items: T[], total: number, q: PaginationQueryDto) {
    return new Paginated(items, { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) });
  }
}
