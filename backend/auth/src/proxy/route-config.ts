import { ForbiddenException } from '@nestjs/common';
import { getEnv } from '../common/config/env.schema';
import { USER_ROLE } from '../common/constants';
import { ErrorCode } from '../common/error-codes';

export type ProxyTarget = 'users' | 'media' | 'pg';

export interface RouteRule {
  target: ProxyTarget;
  requiresAdmin?: boolean;
  ownProfileOnly?: boolean;
}

export function resolveProxyTarget(path: string): ProxyTarget | null {
  if (
    path.startsWith('/v1/users') ||
    path.startsWith('/v1/admin/users')
  ) {
    return 'users';
  }
  if (path.startsWith('/v1/media')) {
    return 'media';
  }
  if (
    path.startsWith('/v1/pgs') ||
    path.startsWith('/v1/cities') ||
    path.startsWith('/v1/amenities') ||
    path.startsWith('/v1/admin/pg') ||
    path.startsWith('/v1/owner/')
  ) {
    return 'pg';
  }
  return null;
}

export function getTargetBaseUrl(target: ProxyTarget): string {
  const env = getEnv();
  switch (target) {
    case 'users':
      return env.USER_SERVICE_URL.replace(/\/$/, '');
    case 'media':
      return env.MEDIA_SERVICE_URL.replace(/\/$/, '');
    case 'pg':
      return env.PG_SERVICE_URL.replace(/\/$/, '');
  }
}

export function isAdminWriteRoute(method: string, path: string): boolean {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return false;
  }
  return path.startsWith('/v1/admin/');
}

export function requiresAdminRole(method: string, path: string): boolean {
  return isAdminWriteRoute(method, path) || path.startsWith('/v1/admin/');
}

export function checkRouteAuthorization(
  method: string,
  path: string,
  userId: string,
  role: string,
): void {
  const isOwnerPath = path.startsWith('/v1/owner/');
  const ownerMayUse =
    isOwnerPath || (method === 'POST' && path === '/v1/media/upload');
  if (
    (isOwnerPath && role !== USER_ROLE.OWNER) ||
    (role === USER_ROLE.OWNER && !ownerMayUse)
  ) {
    throw new ForbiddenException({
      code: ErrorCode.FORBIDDEN,
      message: 'Insufficient permissions',
    });
  }

  if (requiresAdminRole(method, path) && role !== USER_ROLE.ADMIN) {
    throw new ForbiddenException({
      code: ErrorCode.FORBIDDEN,
      message: 'Insufficient permissions',
    });
  }

  if (path === '/v1/users/me' || (method === 'POST' && path === '/v1/users')) {
    return;
  }

  const userMatch = path.match(/^\/v1\/users\/([0-9a-f-]{36})$/i);
  if (userMatch && role !== USER_ROLE.ADMIN && userMatch[1] !== userId) {
    throw new ForbiddenException({
      code: ErrorCode.FORBIDDEN,
      message: 'Insufficient permissions',
    });
  }
}

/** Routes allowed before `POST /v1/users` completes (profile setup). */
export function isExemptFromProfileGate(
  method: string,
  path: string,
  userId: string,
): boolean {
  if (method === 'POST' && path === '/v1/users') {
    return true;
  }
  if (path === '/v1/users/me') {
    return true;
  }
  if (path.startsWith('/v1/media')) {
    return true;
  }
  const ownProfileGet = path.match(/^\/v1\/users\/([0-9a-f-]{36})$/i);
  if (
    ownProfileGet &&
    method === 'GET' &&
    ownProfileGet[1]?.toLowerCase() === userId.toLowerCase()
  ) {
    return true;
  }
  return false;
}

/** True when Auth must verify User Service profile exists before proxying. */
export function requiresCompleteProfile(
  method: string,
  path: string,
  userId: string,
  role?: string,
): boolean {
  // Owners have no customer profile; their routes are gated by owner tokens.
  if (role === USER_ROLE.OWNER || path.startsWith('/v1/owner/')) {
    return false;
  }
  if (!resolveProxyTarget(path)) {
    return false;
  }
  return !isExemptFromProfileGate(method, path, userId);
}

export interface AdminAuditMapping {
  action: string;
  entityType: string;
  extractEntityId: (
    path: string,
    responseBody: unknown,
  ) => string | null;
}

export function resolveAdminAuditMapping(
  method: string,
  path: string,
): AdminAuditMapping | null {
  if (!isAdminWriteRoute(method, path)) {
    return null;
  }

  if (method === 'POST' && path === '/v1/admin/pg') {
    return {
      action: 'PG_CREATE',
      entityType: 'pg',
      extractEntityId: (_path, body) => {
        if (body && typeof body === 'object' && 'pgId' in body) {
          return String((body as { pgId: string }).pgId);
        }
        return null;
      },
    };
  }

  const pgUpdate = path.match(/^\/v1\/admin\/pg\/([0-9a-f-]{36})$/i);
  if (pgUpdate) {
    if (method === 'PUT') {
      return {
        action: 'PG_UPDATE',
        entityType: 'pg',
        extractEntityId: () => pgUpdate[1] ?? null,
      };
    }
    if (method === 'DELETE') {
      return {
        action: 'PG_SOFT_DELETE',
        entityType: 'pg',
        extractEntityId: () => pgUpdate[1] ?? null,
      };
    }
  }

  const ownerAssign = path.match(
    /^\/v1\/admin\/pg-owners\/([0-9a-f-]{36})\/pgs\/([0-9a-f-]{36})$/i,
  );
  if (ownerAssign && (method === 'PUT' || method === 'DELETE')) {
    return {
      action: method === 'PUT' ? 'PG_OWNER_ASSIGN' : 'PG_OWNER_UNASSIGN',
      entityType: 'pg',
      extractEntityId: () => ownerAssign[2] ?? null,
    };
  }

  const review = path.match(
    /^\/v1\/admin\/pg-change-requests\/([0-9a-f-]{36})\/(approve|reject)$/i,
  );
  if (review && method === 'POST') {
    return {
      action:
        review[2]?.toLowerCase() === 'approve'
          ? 'PG_CHANGE_APPROVE'
          : 'PG_CHANGE_REJECT',
      entityType: 'pg_change_request',
      extractEntityId: () => review[1] ?? null,
    };
  }

  const roomsPatch = path.match(
    /^\/v1\/admin\/pg\/([0-9a-f-]{36})\/rooms$/i,
  );
  if (roomsPatch && method === 'PATCH') {
    return {
      action: 'PG_ROOMS_UPDATE',
      entityType: 'pg',
      extractEntityId: () => roomsPatch[1] ?? null,
    };
  }

  return null;
}
