import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import {
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import FormData from 'form-data';
import { firstValueFrom } from 'rxjs';
import { getEnv } from '../common/config/env.schema';
import {
  IDEMPOTENCY_KEY_HEADER,
  INTERNAL_SERVICE_KEY_HEADER,
  REQUEST_ID_HEADER,
  USER_ID_HEADER,
  USER_ROLE_HEADER,
} from '../common/constants';
import { ErrorCode } from '../common/error-codes';
import { AuthService } from '../auth/auth.service';
import { AdminAuditService } from '../admin-audit/admin-audit.service';
import type { AuthUser } from './jwt-auth.guard';
import {
  checkRouteAuthorization,
  getTargetBaseUrl,
  resolveAdminAuditMapping,
  resolveProxyTarget,
} from './route-config';

function isMultipartRequest(req: FastifyRequest): boolean {
  if (typeof req.isMultipart === 'function') {
    return req.isMultipart();
  }
  const contentType = req.headers['content-type'];
  return (
    typeof contentType === 'string' &&
    contentType.includes('multipart/form-data')
  );
}

@Injectable()
export class ProxyService {
  private readonly logger = new Logger(ProxyService.name);
  private readonly internalKey: string;

  constructor(
    private readonly http: HttpService,
    private readonly authService: AuthService,
    private readonly adminAudit: AdminAuditService,
  ) {
    this.internalKey = getEnv().INTERNAL_SERVICE_KEY;
  }

  async forward(
    req: FastifyRequest,
    reply: FastifyReply,
    user: AuthUser,
  ): Promise<void> {
    const url = new URL(req.url, 'http://localhost');
    let path = url.pathname;
    const query = url.search;

    if (path.startsWith('/v1/admin/users') && url.searchParams.has('phoneNumber')) {
      const phoneNumber = url.searchParams.get('phoneNumber')!;
      const userId = await this.authService.findUserIdByPhone(phoneNumber);
      if (!userId) {
        throw new NotFoundException({
          code: ErrorCode.NOT_FOUND,
          message: 'User not found for phone number',
        });
      }
      url.searchParams.delete('phoneNumber');
      url.searchParams.set('userId', userId);
      path = url.pathname;
    }

    const targetPath = `${path}${url.search || query}`;
    const target = resolveProxyTarget(path);
    if (!target) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Route not found',
      });
    }

    checkRouteAuthorization(req.method, path, user.userId, user.role);

    const baseUrl = getTargetBaseUrl(target);
    const fullUrl = `${baseUrl}${targetPath}`;

    const headers = this.buildHeaders(req, user);
    let response;

    if (isMultipartRequest(req)) {
      response = await this.forwardMultipart(req, fullUrl, headers);
    } else {
      response = await this.forwardJson(req, fullUrl, headers);
    }

    const auditMapping = resolveAdminAuditMapping(req.method, path);
    if (
      auditMapping &&
      response.status >= 200 &&
      response.status < 300
    ) {
      let responseBody: unknown;
      try {
        responseBody = JSON.parse(response.data.toString());
      } catch {
        responseBody = null;
      }
      await this.adminAudit.recordSuccess(
        user.userId,
        auditMapping,
        req.method,
        path,
        response.status,
        responseBody,
        req.headers[IDEMPOTENCY_KEY_HEADER] as string | undefined,
      );
    }

    const responseHeaders: Record<string, string> = {};
    for (const [key, value] of Object.entries(response.headers)) {
      if (
        typeof value === 'string' &&
        !['transfer-encoding', 'connection', 'content-encoding'].includes(
          key.toLowerCase(),
        )
      ) {
        responseHeaders[key] = value;
      }
    }

    reply
      .status(response.status)
      .headers(responseHeaders)
      .send(response.data);
  }

  private buildHeaders(
    req: FastifyRequest,
    user: AuthUser,
  ): Record<string, string> {
    const headers: Record<string, string> = {
      [INTERNAL_SERVICE_KEY_HEADER]: this.internalKey,
      [USER_ID_HEADER]: user.userId,
      [USER_ROLE_HEADER]: user.role,
    };

    const requestId = req.headers[REQUEST_ID_HEADER];
    if (typeof requestId === 'string') {
      headers[REQUEST_ID_HEADER] = requestId;
    }

    const idempotencyKey = req.headers[IDEMPOTENCY_KEY_HEADER];
    if (typeof idempotencyKey === 'string') {
      headers[IDEMPOTENCY_KEY_HEADER] = idempotencyKey;
    }

    const contentType = req.headers['content-type'];
    if (typeof contentType === 'string' && !isMultipartRequest(req)) {
      headers['content-type'] = contentType;
    }

    return headers;
  }

  private async forwardJson(
    req: FastifyRequest,
    url: string,
    headers: Record<string, string>,
  ) {
    try {
      return await firstValueFrom(
        this.http.request({
          method: req.method,
          url,
          headers,
          data: req.body,
          validateStatus: () => true,
          responseType: 'arraybuffer',
          timeout: 10000,
        }),
      );
    } catch (error) {
      this.logger.error(
        `Proxy failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Downstream service unavailable',
      });
    }
  }

  private async forwardMultipart(
    req: FastifyRequest,
    url: string,
    headers: Record<string, string>,
  ) {
    if (typeof req.parts !== 'function') {
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Multipart uploads are not available',
      });
    }
    const parts = req.parts();
    const form = new FormData();

    for await (const part of parts) {
      if (part.type === 'file') {
        form.append(part.fieldname, part.file, {
          filename: part.filename,
          contentType: part.mimetype,
        });
      } else {
        form.append(part.fieldname, part.value as string);
      }
    }

    const formHeaders = form.getHeaders();
    try {
      return await firstValueFrom(
        this.http.request({
          method: req.method,
          url,
          headers: { ...headers, ...formHeaders },
          data: form,
          validateStatus: () => true,
          responseType: 'arraybuffer',
          timeout: 10000,
          maxBodyLength: Infinity,
          maxContentLength: Infinity,
        }),
      );
    } catch (error) {
      this.logger.error(
        `Multipart proxy failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Downstream service unavailable',
      });
    }
  }
}
