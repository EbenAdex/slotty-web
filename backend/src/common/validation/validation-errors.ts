import { ValidationError } from 'class-validator';
import { AppException, ErrorCode } from '../exceptions/app.exception';

export interface FieldError {
  /** Dotted path to the field, e.g. "description" or "ticketTypes.0.capacity". */
  field: string;
  message: string;
}

/** Flattens class-validator errors (including nested objects and arrays) into one entry per message. */
export function flattenValidationErrors(errors: ValidationError[], parent = ''): FieldError[] {
  const out: FieldError[] = [];
  for (const error of errors) {
    const field = parent ? `${parent}.${error.property}` : error.property;
    for (const raw of Object.values(error.constraints ?? {})) {
      out.push({ field, message: humanize(raw, error.property, field) });
    }
    if (error.children?.length) out.push(...flattenValidationErrors(error.children, field));
  }
  return out;
}

/** Puts the full field path in the message and rewords the least friendly defaults. */
function humanize(message: string, property: string, field: string): string {
  if (/^property .+ should not exist$/.test(message)) return `${field} is not an accepted field`;
  const text = message.startsWith(property) ? `${field}${message.slice(property.length)}` : message;
  return text
    .replace(/must be longer than or equal to (\d+) characters/, 'must be at least $1 characters long')
    .replace(/must be shorter than or equal to (\d+) characters/, 'must be at most $1 characters long');
}

/**
 * Used by the global ValidationPipe: a readable summary in `message` (the
 * first problem, plus how many more) and every problem in `error.details`
 * as { field, message }.
 */
export function validationExceptionFactory(errors: ValidationError[]): AppException {
  const details = flattenValidationErrors(errors);
  const first = details[0]?.message ?? 'Some fields are not valid';
  const summary = details.length > 1 ? `${first} (and ${details.length - 1} more ${details.length === 2 ? 'problem' : 'problems'})` : first;
  return AppException.badRequest(ErrorCode.ValidationFailed, summary, details);
}
