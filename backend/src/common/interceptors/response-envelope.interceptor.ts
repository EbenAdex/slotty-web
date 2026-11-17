import { CallHandler, ExecutionContext, Injectable, NestInterceptor, StreamableFile } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { map, Observable } from 'rxjs';
import { ApiResult } from '../dto/api-response';
import { RAW_RESPONSE_KEY } from '../decorators/raw-response.decorator';

export interface ApiEnvelopeBody {
  success: true;
  message: string;
  data: unknown;
  meta?: unknown;
}

/** Wraps every successful response in `{ success, message, data, meta }`. */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const raw = this.reflector.getAllAndOverride<boolean>(RAW_RESPONSE_KEY, [context.getHandler(), context.getClass()]);
    if (raw) return next.handle();
    return next.handle().pipe(
      map((value: unknown): unknown => {
        if (value instanceof StreamableFile) return value;
        if (value instanceof ApiResult) {
          const body: ApiEnvelopeBody = { success: true, message: value.message, data: value.data ?? null };
          if (value.meta) body.meta = value.meta;
          return body;
        }
        return { success: true, message: 'OK', data: value ?? null } satisfies ApiEnvelopeBody;
      }),
    );
  }
}
