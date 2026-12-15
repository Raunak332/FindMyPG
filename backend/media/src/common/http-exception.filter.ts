import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import { ErrorCode } from './error-codes';
import { REQUEST_ID_HEADER } from './constants';

interface ErrorBody {
  code?: string;
  message?: string;
  details?: unknown;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<FastifyRequest>();
    const response = ctx.getResponse<FastifyReply>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: string = ErrorCode.INTERNAL_ERROR;
    let message = 'Internal server error';
    let details: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();

      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const errorBody = body as ErrorBody;
        code = errorBody.code ?? this.defaultCodeForStatus(status);
        message = errorBody.message ?? exception.message;
        details = errorBody.details;
      }
    }

    if (!(exception instanceof HttpException)) {
      // Unexpected errors would otherwise vanish behind a generic 500.
      this.logger.error(
        `Unhandled error on ${request.method} ${request.url.split('?')[0]}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const requestId = request.headers[REQUEST_ID_HEADER];
    const errorLabel = HttpStatus[status] ?? 'Error';

    void response
      .status(status)
      // Explicit: a route may have set another type (e.g. text/plain metrics).
      .header('content-type', 'application/json; charset=utf-8')
      .send({
        timestamp: new Date().toISOString(),
        status,
        error: errorLabel.replace(/_/g, ' '),
        code,
        message,
        path: request.url,
        requestId: typeof requestId === 'string' ? requestId : undefined,
        ...(details !== undefined ? { details } : {}),
      });
  }

  private defaultCodeForStatus(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return ErrorCode.VALIDATION_ERROR;
      case HttpStatus.UNAUTHORIZED:
        return ErrorCode.UNAUTHORIZED;
      case HttpStatus.FORBIDDEN:
        return ErrorCode.FORBIDDEN;
      case HttpStatus.NOT_FOUND:
        return ErrorCode.NOT_FOUND;
      case HttpStatus.CONFLICT:
        return ErrorCode.IDEMPOTENCY_KEY_REUSE;
      case HttpStatus.PAYLOAD_TOO_LARGE:
        return ErrorCode.PAYLOAD_TOO_LARGE;
      case HttpStatus.UNSUPPORTED_MEDIA_TYPE:
        return ErrorCode.UNSUPPORTED_MEDIA_TYPE;
      case HttpStatus.SERVICE_UNAVAILABLE:
        return ErrorCode.SERVICE_UNAVAILABLE;
      default:
        return ErrorCode.INTERNAL_ERROR;
    }
  }
}
