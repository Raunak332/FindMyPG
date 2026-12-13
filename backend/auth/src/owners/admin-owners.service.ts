import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma';
import { USER_ROLE } from '../common/constants';
import { ErrorCode } from '../common/error-codes';
import { toE164, validateLocalPhone } from '../common/phone.util';
import { PrismaService } from '../prisma/prisma.module';
import { OwnerAuthService, toOwnerProfile } from './owner-auth.service';
import type { CreateOwnerDto, ListOwnersQueryDto, UpdateOwnerDto } from './owners.dto';

/**
 * Admin flow 1: register a mobile number as an owner (no PG needed).
 * PG assignment (flow 2) is done in PG Service via /v1/admin/pg-owners.
 */
@Injectable()
export class AdminOwnersService {
  private readonly logger = new Logger(AdminOwnersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ownerAuth: OwnerAuthService,
  ) {}

  assertAdmin(role: string): void {
    if (role !== USER_ROLE.ADMIN) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Insufficient permissions',
      });
    }
  }

  async create(adminId: string, dto: CreateOwnerDto) {
    validateLocalPhone(dto.phoneNumber);
    const phoneNumber = toE164(dto.phoneNumber);
    try {
      const owner = await this.prisma.ownerAccount.create({
        data: {
          phoneNumber,
          displayName: dto.displayName?.trim() || null,
          createdBy: adminId,
        },
      });
      await this.audit(adminId, 'OWNER_CREATE', owner.ownerId, { phoneNumber });
      return toOwnerProfile(owner);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException({
          code: ErrorCode.OWNER_ALREADY_EXISTS,
          message: 'This number is already registered as an owner',
        });
      }
      throw error;
    }
  }

  async list(query: ListOwnersQueryDto) {
    const page = query.page ?? 0;
    const size = query.size ?? 20;
    const q = query.q?.trim();
    const digits = q?.replace(/\D/g, '');
    const where: Prisma.OwnerAccountWhereInput = q
      ? {
          OR: [
            ...(digits ? [{ phoneNumber: { contains: digits } }] : []),
            { displayName: { contains: q, mode: 'insensitive' as const } },
          ],
        }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.ownerAccount.count({ where }),
      this.prisma.ownerAccount.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: page * size,
        take: size,
      }),
    ]);
    return {
      content: rows.map(toOwnerProfile),
      page,
      size,
      totalElements: total,
      totalPages: total === 0 ? 0 : Math.ceil(total / size),
    };
  }

  async get(ownerId: string) {
    const owner = await this.prisma.ownerAccount.findUnique({ where: { ownerId } });
    if (!owner) {
      throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'Owner not found' });
    }
    return toOwnerProfile(owner);
  }

  async update(adminId: string, ownerId: string, dto: UpdateOwnerDto) {
    const existing = await this.get(ownerId);
    const owner = await this.prisma.ownerAccount.update({
      where: { ownerId },
      data: {
        ...(dto.displayName !== undefined
          ? { displayName: dto.displayName.trim() || null }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    if (dto.isActive === false && existing.isActive) {
      // Access tokens are refused by the gateway on the next request (it checks
      // is_active); refresh tokens are revoked so no new ones can be minted.
      await this.ownerAuth.revokeAll(ownerId);
    }
    await this.audit(adminId, 'OWNER_UPDATE', ownerId, { ...dto });
    return toOwnerProfile(owner);
  }

  private async audit(
    adminId: string,
    action: string,
    ownerId: string,
    payload: Record<string, unknown>,
  ) {
    try {
      await this.prisma.adminAuditLog.create({
        data: {
          adminId,
          action,
          entityType: 'owner',
          entityId: ownerId,
          payload: payload as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to write admin audit row: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
