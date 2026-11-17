import { Injectable, PipeTransform } from '@nestjs/common';
import { Types } from 'mongoose';
import { AppException, ErrorCode } from '../exceptions/app.exception';

/** Rejects malformed ids with a 400 before they reach a query. */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (typeof value !== 'string' || !/^[a-f0-9]{24}$/i.test(value) || !Types.ObjectId.isValid(value)) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, 'Invalid id');
    }
    return value;
  }
}
