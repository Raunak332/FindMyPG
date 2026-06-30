import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { USER_ROLE } from '../common/constants';
import { AdminUserListQueryDto } from './dto/admin-user-list-query.dto';
import { UsersService } from './users.service';

@ApiTags('admin-users')
@Controller('v1/admin/users')
@UseGuards(RolesGuard)
@Roles(USER_ROLE.ADMIN)
export class AdminUsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List users (admin)' })
  @ApiResponse({ status: 200, description: 'Paginated user list' })
  listUsers(@Query() query: AdminUserListQueryDto) {
    return this.usersService.listAdminUsers(query);
  }
}
