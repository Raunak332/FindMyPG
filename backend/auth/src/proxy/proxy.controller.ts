import {
  All,
  Controller,
  Req,
  Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ProxyService } from './proxy.service';
import type { AuthenticatedRequest } from './jwt-auth.guard';

@ApiExcludeController()
@Controller()
export class ProxyController {
  constructor(private readonly proxyService: ProxyService) {}

  @All(['v1/users', 'v1/users/*'])
  proxyUsers(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    return this.proxyService.forward(
      req,
      reply,
      (req as AuthenticatedRequest).user,
    );
  }

  @All(['v1/admin/users', 'v1/admin/users/*'])
  proxyAdminUsers(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    return this.proxyService.forward(
      req,
      reply,
      (req as AuthenticatedRequest).user,
    );
  }

  @All(['v1/media', 'v1/media/*'])
  proxyMedia(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    return this.proxyService.forward(
      req,
      reply,
      (req as AuthenticatedRequest).user,
    );
  }

  @All(['v1/pgs', 'v1/pgs/*', 'v1/cities', 'v1/cities/*', 'v1/amenities', 'v1/amenities/*'])
  proxyPg(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    return this.proxyService.forward(
      req,
      reply,
      (req as AuthenticatedRequest).user,
    );
  }

  @All([
    'v1/owner/*',
    'v1/admin/pg-owners/*',
    'v1/admin/pg-change-requests',
    'v1/admin/pg-change-requests/*',
  ])
  proxyOwnerDashboard(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    return this.proxyService.forward(
      req,
      reply,
      (req as AuthenticatedRequest).user,
    );
  }

  @All(['v1/admin/pg', 'v1/admin/pg/*'])
  proxyAdminPg(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    return this.proxyService.forward(
      req,
      reply,
      (req as AuthenticatedRequest).user,
    );
  }
}
