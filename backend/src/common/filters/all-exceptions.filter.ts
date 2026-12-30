import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Response } from 'express';
import { Error as MongooseError, mongo } from 'mongoose';
import { RequestContext } from '../context/request-context';
import { AppException, ErrorCode } from '../exceptions/app.exception';

interface ErrorEnvelope {
  success: false;
  message: string;
  error: { code: string; details?: unknown };
  correlationId?: string;
}

const STATUS_TO_CODE: Partial<Record<number, ErrorCode>> = {
  400: ErrorCode.ValidationFailed,
  401: ErrorCode.Unauthorized,
  403: ErrorCode.Forbidden,
  404: ErrorCode.NotFound,
  409: ErrorCode.Conflict,
  429: ErrorCode.RateLimited,
  503: ErrorCode.ServiceUnavailable,
};

/**
 * Converts every error into the standard error envelope. Unexpected errors
 * are logged with the correlation ID and returned as a generic 500 so stack
 * traces, queries and internals never reach clients.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.toEnvelope(exception);
    body.correlationId = RequestContext.correlationId();
    if (status >= 500) {
      const err = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error({ msg: err.message, correlationId: body.correlationId, stack: err.stack });
    }
    if (res.headersSent) return;
    res.status(status).json(body);
  }

  private toEnvelope(exception: unknown): { status: number; body: ErrorEnvelope } {
    if (exception instanceof AppException) {
      return {
        status: exception.getStatus(),
        body: { success: false, message: exception.message, error: { code: exception.code, details: exception.extra.details } },
      };
    }
    if (exception instanceof ThrottlerException) {
      return {
        status: HttpStatus.TOO_MANY_REQUESTS,
        body: { success: false, message: 'Too many requests, please slow down', error: { code: ErrorCode.RateLimited } },
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      let message = exception.message;
      let details: unknown;
      if (typeof response === 'object' && response !== null && 'message' in response) {
        const raw = (response as { message: unknown }).message;
        // class-validator produces an array of messages from ValidationPipe.
        if (Array.isArray(raw)) {
          // Normally handled by validationExceptionFactory; keep the real messages if not.
          const list = raw.map(String);
          message = list.length ? `${list[0]}${list.length > 1 ? ` (and ${list.length - 1} more)` : ''}` : 'Some fields are not valid';
          details = list.map((m) => ({ field: m.split(' ')[0], message: m }));
        } else if (typeof raw === 'string') {
          message = raw;
        }
      }
      return {
        status,
        body: { success: false, message, error: { code: STATUS_TO_CODE[status] ?? ErrorCode.InternalError, details } },
      };
    }
    if (exception instanceof mongo.MongoServerError && exception.code === 11000) {
      return {
        status: HttpStatus.CONFLICT,
        body: { success: false, message: 'A record with these details already exists', error: { code: ErrorCode.Conflict } },
      };
    }
    if (exception instanceof MongooseError.CastError) {
      return {
        status: HttpStatus.BAD_REQUEST,
        body: { success: false, message: `Invalid value for ${exception.path}`, error: { code: ErrorCode.ValidationFailed } },
      };
    }
    if (exception instanceof MongooseError.ValidationError) {
      return {
        status: HttpStatus.BAD_REQUEST,
        body: {
          success: false,
          message: Object.values(exception.errors)[0]?.message ?? 'Some fields are not valid',
          error: { code: ErrorCode.ValidationFailed, details: Object.values(exception.errors).map((e) => ({ field: e.path, message: e.message })) },
        },
      };
    }
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { success: false, message: 'Something went wrong. Please try again.', error: { code: ErrorCode.InternalError } },
    };
  }
}
