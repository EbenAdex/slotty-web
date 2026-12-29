import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsJWT, IsNotEmpty, IsOptional, IsString, Length, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { UserResponseDto } from '../../users/dto/user.dto';

/** Passwords: 10+ chars with at least one letter and one digit. */
const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{10,128}$/;
const PASSWORD_MESSAGE = 'Password must be 10-128 characters and include a letter and a number';

export class RequestOtpDto {
  @ApiProperty({ description: 'Email address or phone number (Nigerian local format accepted)', example: 'ada@example.com' })
  @IsString() @IsNotEmpty() @MaxLength(254)
  identifier!: string;
}

export class VerifyOtpDto extends RequestOtpDto {
  @ApiProperty({ example: '123456' })
  @IsString() @Matches(/^\d{6}$/, { message: 'Code must be 6 digits' })
  code!: string;
}

export class RegisterDto {
  @ApiProperty({ example: 'Ada Obi' })
  @IsString() @Length(2, 120)
  fullName!: string;

  @ApiPropertyOptional({ example: 'ada@example.com' })
  @ValidateIf((o: RegisterDto) => !o.phone)
  @IsString() @MaxLength(254)
  email?: string;

  @ApiPropertyOptional({ example: '08031234567' })
  @ValidateIf((o: RegisterDto) => !o.email)
  @IsString() @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ description: 'Optional. Accounts can always sign in with a one-time code.', example: 'correct-horse-42' })
  @IsOptional() @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  password?: string;

  @ApiPropertyOptional({ example: 'ADE-2027', description: 'Optional director code. Checked server-side; an invalid code is rejected with 422 DIRECTOR_CODE_INVALID.' })
  @IsOptional() @IsString() @Length(3, 32)
  directorCode?: string;
}

export class PasswordLoginDto extends RequestOtpDto {
  @ApiProperty({ example: 'correct-horse-42' })
  @IsString() @MinLength(1) @MaxLength(128)
  password!: string;
}

export class GoogleLoginDto {
  @ApiProperty({ description: 'Google Identity Services ID token' })
  @IsJWT()
  idToken!: string;

  @ApiPropertyOptional({ example: 'ADE-2027', description: 'Optional director code, applied only when this creates a new account. Checked server-side; an invalid code is rejected with 422 DIRECTOR_CODE_INVALID.' })
  @IsOptional() @IsString() @Length(3, 32)
  directorCode?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString() @IsNotEmpty() @MaxLength(200)
  refreshToken!: string;
}

export class ResetPasswordDto extends VerifyOtpDto {
  @ApiProperty({ example: 'new-horse-battery-7' })
  @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  newPassword!: string;
}

export class ChangePasswordDto {
  @ApiPropertyOptional({ description: 'Required when the account already has a password' })
  @IsOptional() @IsString() @MaxLength(128)
  currentPassword?: string;

  @ApiProperty()
  @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  newPassword!: string;
}

export enum ContactKind {
  Email = 'EMAIL',
  Phone = 'PHONE',
}

export class ContactVerificationRequestDto {
  @ApiProperty({ enum: ContactKind })
  @IsEnum(ContactKind)
  kind!: ContactKind;

  @ApiProperty({ example: '+2348031234567' })
  @IsString() @IsNotEmpty() @MaxLength(254)
  value!: string;
}

export class ContactVerificationConfirmDto extends ContactVerificationRequestDto {
  @ApiProperty({ example: '123456' })
  @IsString() @Matches(/^\d{6}$/)
  code!: string;
}

export class MfaCodeDto {
  @ApiProperty({ example: '492039' })
  @IsString() @Matches(/^\d{6}$/)
  code!: string;
}

export class AuthTokensDto {
  @ApiProperty() accessToken!: string;
  @ApiProperty({ description: 'Single-use. Store securely; each refresh returns a new one.' }) refreshToken!: string;
  @ApiProperty({ example: 900, description: 'Access token lifetime in seconds' }) accessTokenExpiresIn!: number;
  @ApiProperty() refreshTokenExpiresAt!: Date;
  @ApiProperty({ type: UserResponseDto }) user!: UserResponseDto;
  @ApiProperty({ description: 'True when this sign-in created the account' }) isNewUser!: boolean;
  @ApiProperty({ description: 'True for admins: call /auth/mfa/verify (or setup) before admin routes' }) mfaRequired!: boolean;
}

export class RefreshResponseDto {
  @ApiProperty() accessToken!: string;
  @ApiProperty() refreshToken!: string;
  @ApiProperty() accessTokenExpiresIn!: number;
  @ApiProperty() refreshTokenExpiresAt!: Date;
}

export class MfaSetupResponseDto {
  @ApiProperty({ description: 'Base32 secret for manual entry' }) secret!: string;
  @ApiProperty({ description: 'otpauth:// URL to render as a QR code' }) otpauthUrl!: string;
}

export class MfaVerifiedResponseDto {
  @ApiProperty({ description: 'New access token carrying the verified-MFA claim' }) accessToken!: string;
}

export class SessionResponseDto {
  @ApiProperty() id!: string;
  @ApiPropertyOptional() userAgent?: string;
  @ApiPropertyOptional() ip?: string;
  @ApiProperty() createdAt!: Date;
  @ApiPropertyOptional() lastUsedAt?: Date;
  @ApiProperty() current!: boolean;
}
