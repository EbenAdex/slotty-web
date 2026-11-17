import { applyDecorators, HttpStatus, Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import type { ReferenceObject, SchemaObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { ErrorResponseDto, PaginationMetaDto } from '../dto/api-response';

interface EnvelopeOptions {
  status?: HttpStatus;
  description?: string;
  isArray?: boolean;
  paginated?: boolean;
}

/**
 * Documents the standard `{ success, message, data, meta }` envelope with a
 * concrete `data` schema, so the OpenAPI document matches what the
 * ResponseEnvelopeInterceptor actually returns.
 */
export function ApiEnvelope(model: Type<unknown> | null, options: EnvelopeOptions = {}): MethodDecorator {
  const status = options.status ?? HttpStatus.OK;
  const dataSchema: SchemaObject | ReferenceObject = model
    ? options.isArray || options.paginated
      ? { type: 'array', items: { $ref: getSchemaPath(model) } }
      : { $ref: getSchemaPath(model) }
    : { type: 'object', nullable: true, example: null };
  const properties: Record<string, SchemaObject | ReferenceObject> = {
    success: { type: 'boolean', example: true },
    message: { type: 'string', example: 'OK' },
    data: dataSchema,
  };
  if (options.paginated) properties.meta = { $ref: getSchemaPath(PaginationMetaDto) };

  const decorators = [
    ApiExtraModels(PaginationMetaDto, ErrorResponseDto, ...(model ? [model] : [])),
    ApiResponse({
      status,
      description: options.description,
      schema: { type: 'object', required: ['success', 'message', 'data'], properties },
    }),
  ];
  return applyDecorators(...decorators);
}

/** Documents the standard error envelope for the given status codes. */
export function ApiErrors(...statuses: HttpStatus[]): MethodDecorator & ClassDecorator {
  const descriptions: Partial<Record<HttpStatus, string>> = {
    [HttpStatus.BAD_REQUEST]: 'Validation failed or business rule violated',
    [HttpStatus.UNAUTHORIZED]: 'Missing or invalid access token',
    [HttpStatus.FORBIDDEN]: 'Authenticated but not allowed',
    [HttpStatus.NOT_FOUND]: 'Resource not found',
    [HttpStatus.CONFLICT]: 'Conflicts with current state (e.g. sold out, duplicate)',
    [HttpStatus.UNPROCESSABLE_ENTITY]: 'Request understood but cannot be processed in the current state',
    [HttpStatus.TOO_MANY_REQUESTS]: 'Rate limit exceeded',
  };
  return applyDecorators(
    ApiExtraModels(ErrorResponseDto),
    ...statuses.map((status) =>
      ApiResponse({ status, description: descriptions[status] ?? 'Error', type: ErrorResponseDto }),
    ),
  );
}
