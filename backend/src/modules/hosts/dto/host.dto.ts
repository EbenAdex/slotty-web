import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUrl, Length, Matches, MaxLength } from 'class-validator';
import { HostVerificationStatus } from '../../../common/enums';
import { HostProfileDocument } from '../schemas/host-profile.schema';

export class OnboardHostDto {
  @ApiProperty({ example: 'Lagos Jazz Collective', description: 'Public name shown on event pages' })
  @IsString() @Length(2, 120)
  displayName!: string;

  @ApiPropertyOptional({ example: 'LJC Events Ltd' })
  @IsOptional() @IsString() @MaxLength(160)
  organisationName?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(2000)
  bio?: string;
}

export class UpdateHostProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 120) displayName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) organisationName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) bio?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ protocols: ['https'], require_protocol: true }) avatarUrl?: string;
}

export class SubmitVerificationDto {
  @ApiProperty({ example: 'Adaeze Chioma Obi', description: 'Full legal name; the payout bank account name must match it' })
  @IsString() @Length(3, 160)
  legalName!: string;
}

export class BankDetailsDto {
  @ApiProperty({ example: '058', description: 'Bank code from GET /hosts/banks' })
  @IsString() @Matches(/^[0-9A-Za-z]{2,10}$/)
  bankCode!: string;

  @ApiProperty({ example: '0123456789', description: '10-digit NUBAN' })
  @IsString() @Matches(/^\d{10}$/, { message: 'Account number must be 10 digits' })
  accountNumber!: string;
}

export class BankDto {
  @ApiProperty() name!: string;
  @ApiProperty() code!: string;
}

export class BankDetailsResponseDto {
  @ApiProperty() bankName!: string;
  @ApiProperty({ example: '6789' }) accountNumberLast4!: string;
  @ApiProperty() accountName!: string;
  @ApiProperty() verifiedAt!: Date;
}

export class BankChangeRequestResponseDto {
  @ApiProperty() approvalId!: string;
  @ApiProperty() bankName!: string;
  @ApiProperty() accountNumberLast4!: string;
  @ApiProperty() accountName!: string;
  @ApiProperty({ description: 'Whether the bank account name matches the verified legal name' }) nameMatches!: boolean;
  @ApiProperty({ example: 'PENDING' }) status!: string;
}

export class HostProfileResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() userId!: string;
  @ApiProperty() displayName!: string;
  @ApiPropertyOptional() organisationName?: string;
  @ApiPropertyOptional() bio?: string;
  @ApiPropertyOptional() avatarUrl?: string;
  @ApiPropertyOptional() legalName?: string;
  @ApiProperty({ enum: HostVerificationStatus }) verificationStatus!: HostVerificationStatus;
  @ApiPropertyOptional({ nullable: true }) verificationNote?: string | null;
  @ApiProperty() isVerified!: boolean;
  @ApiPropertyOptional({ type: BankDetailsResponseDto, nullable: true }) bankDetails!: BankDetailsResponseDto | null;
  @ApiProperty({ description: 'Max capacity per ticket type for this host; null = no cap', nullable: true, type: Number })
  maxCapacityPerTicketType!: number | null;
  @ApiProperty() earlyPayoutEnabled!: boolean;
  @ApiProperty() createdAt!: Date;
}

export class PublicHostProfileDto {
  @ApiProperty() hostId!: string;
  @ApiProperty() displayName!: string;
  @ApiPropertyOptional() organisationName?: string;
  @ApiPropertyOptional() bio?: string;
  @ApiPropertyOptional() avatarUrl?: string;
  @ApiProperty({ description: 'Verified host badge' }) isVerified!: boolean;
  @ApiProperty() memberSince!: Date;
}

export function toPublicHostProfile(profile: HostProfileDocument): PublicHostProfileDto {
  return {
    hostId: String(profile.userId),
    displayName: profile.displayName,
    organisationName: profile.organisationName,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl,
    isVerified: profile.verificationStatus === HostVerificationStatus.Verified,
    memberSince: profile.createdAt,
  };
}

/** `includeFinance` = false redacts bank details (e.g. for support staff). */
export function toHostProfileResponse(profile: HostProfileDocument, capacityCap: number | null, includeFinance = true): HostProfileResponseDto {
  return {
    id: profile.id,
    userId: String(profile.userId),
    displayName: profile.displayName,
    organisationName: profile.organisationName,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl,
    legalName: profile.legalName,
    verificationStatus: profile.verificationStatus,
    verificationNote: profile.verificationNote,
    isVerified: profile.verificationStatus === HostVerificationStatus.Verified,
    bankDetails:
      includeFinance && profile.bankDetails
        ? {
            bankName: profile.bankDetails.bankName,
            accountNumberLast4: profile.bankDetails.accountNumberLast4,
            accountName: profile.bankDetails.accountName,
            verifiedAt: profile.bankDetails.verifiedAt,
          }
        : null,
    maxCapacityPerTicketType: capacityCap,
    earlyPayoutEnabled: profile.earlyPayoutEnabled,
    createdAt: profile.createdAt,
  };
}
