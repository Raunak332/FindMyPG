import { Injectable, NestMiddleware } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';

const STRIP_HEADERS = [
  'x-user-id',
  'x-user-role',
  'x-internal-service-key',
  'x-real-ip',
  'true-client-ip',
  'cf-connecting-ip',
];

@Injectable()
export class StripHeadersMiddleware implements NestMiddleware {
  use(req: FastifyRequest, _res: FastifyReply, next: () => void): void {
    for (const header of STRIP_HEADERS) {
      delete req.headers[header];
    }
    next();
  }
}
