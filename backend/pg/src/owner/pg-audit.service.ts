import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma';
import { PrismaService } from '../prisma/prisma.module';
import {
  buildPageResponse,
  resolvePagination,
} from '../common/pagination/pagination.util';
import { ADMIN_LIST_SIZE } from './owner.constants';

export interface FieldChange {
  field: string;
  old: unknown;
  new: unknown;
}

export interface AuditEntryInput {
  pgId: string;
  actorId: string;
  actorRole: string;
  action: string;
  fields: FieldChange[];
  meta?: Record<string, unknown>;
}

type Tx = Prisma.TransactionClient | PrismaService;

/** Field-level history of changes made through the owner dashboard. */
@Injectable()
export class PgAuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntryInput, tx: Tx = this.prisma): Promise<void> {
    await tx.pgAuditLog.create({
      data: {
        pgId: entry.pgId,
        actorId: entry.actorId,
        actorRole: entry.actorRole,
        action: entry.action,
        changes: {
          fields: entry.fields,
          ...(entry.meta ? { meta: entry.meta } : {}),
        } as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async list(pgId: string, page?: number, size?: number) {
    const pagination = resolvePagination(page, size, ADMIN_LIST_SIZE);
    const where = { pgId };
    const [total, rows] = await Promise.all([
      this.prisma.pgAuditLog.count({ where }),
      this.prisma.pgAuditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.size,
      }),
    ]);
    return buildPageResponse(
      rows.map((row) => {
        const changes = (row.changes ?? {}) as {
          fields?: FieldChange[];
          meta?: Record<string, unknown>;
        };
        return {
          id: row.id,
          action: row.action,
          actorId: row.actorId,
          actorRole: row.actorRole,
          fields: changes.fields ?? [],
          meta: changes.meta ?? null,
          createdAt: row.createdAt.toISOString(),
        };
      }),
      pagination.page,
      pagination.size,
      total,
    );
  }
}

/** Returns one FieldChange per key whose value differs (deep-compared as JSON). */
export function diffFields(
  previous: Record<string, unknown>,
  next: Record<string, unknown>,
  prefix = '',
): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined) {
      continue;
    }
    const before = previous[key] ?? null;
    if (JSON.stringify(before) !== JSON.stringify(value)) {
      changes.push({ field: `${prefix}${key}`, old: before, new: value });
    }
  }
  return changes;
}
