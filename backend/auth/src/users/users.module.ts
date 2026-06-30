import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { UsersClient } from './users.client';

@Module({
  imports: [
    HttpModule.register({
      timeout: 5000,
    }),
  ],
  providers: [UsersClient],
  exports: [UsersClient],
})
export class UsersModule {}
