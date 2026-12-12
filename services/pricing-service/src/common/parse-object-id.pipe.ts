import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { isValidObjectId } from 'mongoose';

// Validate that route :id parameters are valid MongoDB ObjectIds.
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isValidObjectId(value)) {
      throw new BadRequestException({ code: 'INVALID_ID', message: 'Invalid MongoDB ObjectId' });
    }
    return value;
  }
}
