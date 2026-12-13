import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { AdminUsersController } from './admin-users.controller';
import { InternalUsersController } from './internal-users.controller';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [MediaModule],
  controllers: [UsersController, AdminUsersController, InternalUsersController],
  providers: [UsersService],
})
export class UsersModule {}
