import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

/** Pipe (NestJS building block, my own): turns ?limit= into a number between 1 and `max`, default `fallback`. */
@Injectable()
export class ParseLimitPipe implements PipeTransform<string | undefined, number> {
  constructor(private readonly fallback = 5, private readonly max = 20) {}

  transform(value?: string) {
    if (value === undefined || value === '') return this.fallback;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n > this.max) {
      throw new BadRequestException(`limit must be a whole number from 1 to ${this.max}`);
    }
    return n;
  }
}
