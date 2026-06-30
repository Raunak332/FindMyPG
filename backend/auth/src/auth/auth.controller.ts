import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Public } from '../common/public.decorator';
import { AuthService } from './auth.service';
import {
  LogoutDto,
  OtpSendDto,
  OtpVerifyDto,
  RefreshTokenDto,
} from './dto/auth.dto';
import {
  OtpSendResponseDto,
  OtpVerifySignupResponseDto,
  RefreshResponseDto,
  SessionListResponseDto,
  AuthTokensResponseDto,
} from './dto/auth-response.dto';
import type { AuthenticatedRequest } from '../proxy/jwt-auth.guard';

@ApiTags('auth')
@Controller('v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('otp/send')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send OTP to phone number' })
  @ApiResponse({ status: 200, type: OtpSendResponseDto })
  sendOtp(@Body() dto: OtpSendDto, @Req() req: FastifyRequest) {
    return this.authService.sendOtp(dto, req);
  }

  @Public()
  @Post('otp/verify')
  @ApiOperation({ summary: 'Verify OTP and issue tokens' })
  @ApiResponse({ status: 200, type: AuthTokensResponseDto })
  @ApiResponse({ status: 201, type: OtpVerifySignupResponseDto })
  async verifyOtp(
    @Body() dto: OtpVerifyDto,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) res: FastifyReply,
  ) {
    const result = await this.authService.verifyOtp(dto, req);
    res.status(result.status);
    return result.body;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue new access token' })
  @ApiResponse({ status: 200, type: RefreshResponseDto })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout and revoke all sessions' })
  @ApiResponse({ status: 204, description: 'Logged out' })
  async logout(
    @Body() dto: LogoutDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<void> {
    await this.authService.logout(dto, {
      userId: req.user.userId,
      jti: req.user.jti,
      exp: req.user.exp,
    });
  }

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active refresh sessions' })
  @ApiResponse({ status: 200, type: SessionListResponseDto })
  listSessions(
    @Req() req: AuthenticatedRequest,
    @Headers('x-session-id') sessionId?: string,
  ) {
    return this.authService.listSessions(req.user.userId, sessionId);
  }

  @Delete('sessions/:sessionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a refresh session' })
  @ApiResponse({ status: 204, description: 'Session revoked' })
  async revokeSession(
    @Param('sessionId') sessionId: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<void> {
    await this.authService.revokeSession(req.user.userId, sessionId);
  }
}
