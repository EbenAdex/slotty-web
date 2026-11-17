import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { requestContextStorage } from '../context/request-context';

const HEADER = 'x-request-id';
const VALID_INCOMING_ID = /^[A-Za-z0-9._-]{8,128}$/;

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.header(HEADER);
    // Accept an upstream ID (load balancer / frontend) only if it is well formed, to avoid log injection.
    const correlationId = incoming && VALID_INCOMING_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader(HEADER, correlationId);
    requestContextStorage.run(
      { correlationId, ip: req.ip, userAgent: req.header('user-agent')?.slice(0, 512) },
      () => next(),
    );
  }
}
