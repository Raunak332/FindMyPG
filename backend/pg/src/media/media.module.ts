import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { MediaClient } from './media.client';

@Module({
  imports: [HttpModule],
  providers: [MediaClient],
  exports: [MediaClient],
})
export class MediaModule {}
