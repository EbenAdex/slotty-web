import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { MfaService } from './mfa.service';
import { OtpService } from './otp.service';
import { TokenService } from './token.service';

@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, OtpService, TokenService, GoogleAuthService, MfaService],
  exports: [TokenService, AuthService],
})
export class AuthModule {}
