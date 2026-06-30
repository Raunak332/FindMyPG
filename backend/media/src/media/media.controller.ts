import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiExcludeController,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/auth/current-user.decorator';
import { Public } from '../common/auth/public.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { UuidPipe } from '../common/uuid.pipe';
import { MediaService } from './media.service';
import { MediaItemResponseDto, UploadResponseDto } from './dto/media-response.dto';

@ApiExcludeController()
@ApiTags('internal-media')
@Controller('internal/v1/media')
@Public()
@UseGuards(RolesGuard)
export class InternalMediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Get('batch')
  @ApiOperation({ summary: 'Batch metadata lookup (S2S)' })
  batch(@Query('ids') ids: string) {
    return this.mediaService.batchLookup(ids);
  }

  @Post(':mediaId/link')
  @HttpCode(HttpStatus.OK)
  link(@Param('mediaId', UuidPipe) mediaId: string) {
    return this.mediaService.link(mediaId);
  }

  @Post(':mediaId/unlink')
  @HttpCode(HttpStatus.OK)
  unlink(@Param('mediaId', UuidPipe) mediaId: string) {
    return this.mediaService.unlink(mediaId);
  }
}

@ApiTags('media')
@Controller('v1/media')
@UseGuards(RolesGuard)
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('upload')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Upload media file' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'mediaType'],
      properties: {
        file: { type: 'string', format: 'binary' },
        mediaType: {
          type: 'string',
          enum: ['PROFILE_PHOTO', 'PG_IMAGE'],
        },
      },
    },
  })
  @ApiResponse({ status: 201, type: UploadResponseDto })
  upload(
    @Req() request: FastifyRequest,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mediaService.uploadFromRequest(request, user);
  }

  @Get(':mediaId')
  @ApiOperation({ summary: 'Get media metadata by id' })
  @ApiResponse({ status: 200, type: MediaItemResponseDto })
  getById(
    @Param('mediaId', UuidPipe) mediaId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mediaService.getById(mediaId, user);
  }
}
