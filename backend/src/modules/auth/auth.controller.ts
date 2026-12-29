import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { Authenticated, CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { toUserResponse, UserResponseDto } from '../users/dto/user.dto';
import { AuthService } from './auth.service';
import {
  AuthTokensDto,
  ChangePasswordDto,
  ContactVerificationConfirmDto,
  ContactVerificationRequestDto,
  GoogleLoginDto,
  MfaCodeDto,
  MfaSetupResponseDto,
  MfaVerifiedResponseDto,
  PasswordLoginDto,
  RefreshResponseDto,
  RefreshTokenDto,
  RegisterDto,
  RequestOtpDto,
  ResetPasswordDto,
  SessionResponseDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { MfaService } from './mfa.service';
import { TokenService } from './token.service';

/** Tight limits on credential endpoints (per client IP). */
const OTP_THROTTLE = { default: { limit: 5, ttl: 60_000 } };
const LOGIN_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
    private readonly mfa: MfaService,
  ) {}

  @Public()
  @Throttle(OTP_THROTTLE)
  @Post('otp/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send a one-time sign-in code',
    description: 'Works for new and existing accounts: verifying the code signs in, creating the account on first use. Same response either way.',
  })
  @ApiEnvelope(null)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.TOO_MANY_REQUESTS)
  async requestOtp(@Body() dto: RequestOtpDto): Promise<ApiResult<null>> {
    await this.auth.requestLoginOtp(dto.identifier);
    return new ApiResult(null, 'If the details are valid, a code has been sent');
  }

  @Public()
  @Throttle(LOGIN_THROTTLE)
  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify a sign-in code and receive tokens' })
  @ApiEnvelope(AuthTokensDto)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.FORBIDDEN, HttpStatus.TOO_MANY_REQUESTS)
  async verifyOtp(@Body() dto: VerifyOtpDto): Promise<ApiResult<AuthTokensDto>> {
    return new ApiResult(await this.auth.verifyLoginOtp(dto.identifier, dto.code), 'Signed in');
  }

  @Public()
  @Throttle(OTP_THROTTLE)
  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Register',
    description: 'Sends a verification code. The account (and optional password) is created when the code is verified via /auth/otp/verify.',
  })
  @ApiEnvelope(null, { status: HttpStatus.ACCEPTED })
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.TOO_MANY_REQUESTS)
  async register(@Body() dto: RegisterDto): Promise<ApiResult<null>> {
    await this.auth.register(dto);
    return new ApiResult(null, 'Check your email or phone for a verification code');
  }

  @Public()
  @Throttle(LOGIN_THROTTLE)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with password', description: 'Only for accounts that have set a password and verified the identifier.' })
  @ApiEnvelope(AuthTokensDto)
  @ApiErrors(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN, HttpStatus.TOO_MANY_REQUESTS)
  async login(@Body() dto: PasswordLoginDto): Promise<ApiResult<AuthTokensDto>> {
    return new ApiResult(await this.auth.loginWithPassword(dto.identifier, dto.password), 'Signed in');
  }

  @Public()
  @Throttle(LOGIN_THROTTLE)
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with a Google ID token' })
  @ApiEnvelope(AuthTokensDto)
  @ApiErrors(HttpStatus.UNAUTHORIZED, HttpStatus.SERVICE_UNAVAILABLE)
  async google(@Body() dto: GoogleLoginDto): Promise<ApiResult<AuthTokensDto>> {
    return new ApiResult(await this.auth.loginWithGoogle(dto.idToken, dto.directorCode), 'Signed in');
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rotate tokens',
    description: 'Refresh tokens are single-use. Reusing an old one ends the session. Clients must not refresh concurrently.',
  })
  @ApiEnvelope(RefreshResponseDto)
  @ApiErrors(HttpStatus.UNAUTHORIZED)
  async refresh(@Body() dto: RefreshTokenDto): Promise<RefreshResponseDto> {
    return this.auth.refresh(dto.refreshToken);
  }

  @Authenticated()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'End the current session' })
  @ApiEnvelope(null)
  async logout(@CurrentUser() user: AuthUser): Promise<ApiResult<null>> {
    await this.auth.logout(user.sessionId);
    return new ApiResult(null, 'Signed out');
  }

  @Authenticated()
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'End all sessions on all devices' })
  @ApiEnvelope(null)
  async logoutAll(@CurrentUser() user: AuthUser): Promise<ApiResult<null>> {
    await this.auth.logoutAll(user.id);
    return new ApiResult(null, 'Signed out everywhere');
  }

  @Authenticated()
  @Get('sessions')
  @ApiOperation({ summary: 'List my active sessions' })
  @ApiEnvelope(SessionResponseDto, { isArray: true })
  async sessions(@CurrentUser() user: AuthUser): Promise<SessionResponseDto[]> {
    const sessions = await this.tokens.listActiveSessions(user.id);
    return sessions.map((s) => ({
      id: s.id,
      userAgent: s.userAgent,
      ip: s.ip,
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt,
      current: s.id === user.sessionId,
    }));
  }

  @Authenticated()
  @Delete('sessions/:sessionId')
  @ApiOperation({ summary: 'End one of my sessions' })
  @ApiEnvelope(null)
  async revokeSession(@CurrentUser() user: AuthUser, @Param('sessionId', ParseObjectIdPipe) sessionId: string): Promise<ApiResult<null>> {
    const sessions = await this.tokens.listActiveSessions(user.id);
    if (sessions.some((s) => s.id === sessionId)) await this.tokens.revokeSession(sessionId, 'user_revoked');
    return new ApiResult(null, 'Session ended');
  }

  @Public()
  @Throttle(OTP_THROTTLE)
  @Post('password/forgot')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a password reset code' })
  @ApiEnvelope(null)
  async forgotPassword(@Body() dto: RequestOtpDto): Promise<ApiResult<null>> {
    await this.auth.requestPasswordReset(dto.identifier);
    return new ApiResult(null, 'If an account exists, a reset code has been sent');
  }

  @Public()
  @Throttle(LOGIN_THROTTLE)
  @Post('password/reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password with a code', description: 'Ends all existing sessions.' })
  @ApiEnvelope(null)
  @ApiErrors(HttpStatus.BAD_REQUEST)
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<ApiResult<null>> {
    await this.auth.resetPassword(dto.identifier, dto.code, dto.newPassword);
    return new ApiResult(null, 'Password updated. Please sign in again.');
  }

  @Authenticated()
  @Throttle(LOGIN_THROTTLE)
  @Post('password/change')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set or change my password', description: 'Other sessions are ended.' })
  @ApiEnvelope(null)
  @ApiErrors(HttpStatus.UNAUTHORIZED)
  async changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto): Promise<ApiResult<null>> {
    await this.auth.changePassword(user.id, user.sessionId, dto.currentPassword, dto.newPassword);
    return new ApiResult(null, 'Password updated');
  }

  @Authenticated()
  @Throttle(OTP_THROTTLE)
  @Post('contact/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Add or verify an email/phone on my account (sends a code)' })
  @ApiEnvelope(null)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.CONFLICT)
  async requestContact(@CurrentUser() user: AuthUser, @Body() dto: ContactVerificationRequestDto): Promise<ApiResult<null>> {
    await this.auth.requestContactVerification(user.id, dto.kind, dto.value);
    return new ApiResult(null, 'Verification code sent');
  }

  @Authenticated()
  @Throttle(LOGIN_THROTTLE)
  @Post('contact/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm an email/phone with the code' })
  @ApiEnvelope(UserResponseDto)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.CONFLICT)
  async confirmContact(@CurrentUser() user: AuthUser, @Body() dto: ContactVerificationConfirmDto): Promise<UserResponseDto> {
    return toUserResponse(await this.auth.confirmContactVerification(user.id, dto.kind, dto.value, dto.code));
  }

  @Authenticated()
  @Post('mfa/setup')
  @ApiOperation({ summary: 'Admin: start TOTP two-factor setup', description: 'Returns a secret to add to an authenticator app.' })
  @ApiEnvelope(MfaSetupResponseDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.FORBIDDEN, HttpStatus.CONFLICT)
  async mfaSetup(@CurrentUser() user: AuthUser): Promise<MfaSetupResponseDto> {
    return this.mfa.beginSetup(user.id, user.email ?? user.phone ?? user.id);
  }

  @Authenticated()
  @Throttle(LOGIN_THROTTLE)
  @Post('mfa/enable')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin: confirm TOTP setup', description: 'Also marks the current session as MFA-verified.' })
  @ApiEnvelope(MfaVerifiedResponseDto)
  @ApiErrors(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN)
  async mfaEnable(@CurrentUser() user: AuthUser, @Body() dto: MfaCodeDto): Promise<MfaVerifiedResponseDto> {
    await this.mfa.enable(user.id, dto.code);
    return { accessToken: await this.tokens.markMfaVerified(user.sessionId, user.id) };
  }

  @Authenticated()
  @Throttle(LOGIN_THROTTLE)
  @Post('mfa/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin: verify a TOTP code for this session', description: 'Valid for 12 hours per session.' })
  @ApiEnvelope(MfaVerifiedResponseDto)
  @ApiErrors(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN)
  async mfaVerify(@CurrentUser() user: AuthUser, @Body() dto: MfaCodeDto): Promise<MfaVerifiedResponseDto> {
    await this.mfa.verify(user.id, dto.code);
    return { accessToken: await this.tokens.markMfaVerified(user.sessionId, user.id) };
  }
}
