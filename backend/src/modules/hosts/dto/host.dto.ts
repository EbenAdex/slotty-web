import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, IsString, IsUrl, Length, Matches, MaxLength, ValidateNested } from 'class-validator';
import { HostVerificationStatus } from '../../../common/enums';
import { SocialsDto, SocialsResponseDto, toSocialsResponse } from '../../../common/socials';
import { HostProfileDocument } from '../schemas/host-profile.schema';

export class OnboardHostDto {
  @ApiProperty({ example: 'Lagos Jazz Collective', description: 'Public name shown on event pages' })
  @IsString() @Length(2, 120)
  displayName!: string;

  @ApiPropertyOptional({ example: 'ADE-2027', description: "Optional director code (ignored if the account already has a director from signup, which is carried over)" })
  @IsOptional() @IsString() @Length(3, 32)
  directorCode?: string;

  @ApiPropertyOptional({ example: 'LJC Events Ltd' })
  @IsOptional() @IsString() @MaxLength(160)
  organisationName?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(2000)
  bio?: string;

  @ApiPropertyOptional({ type: SocialsDto, description: 'Public social handles; only the keys sent change, "" or null removes one' })
  @IsOptional() @ValidateNested() @Type(() => SocialsDto)
  socials?: SocialsDto;
}

export class UpdateHostProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 120) displayName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) organisationName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) bio?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ protocols: ['https'], require_protocol: true }) avatarUrl?: string;

  @ApiPropertyOptional({ type: SocialsDto, description: 'Public social handles; only the keys sent change, "" or null removes one' })
  @IsOptional() @ValidateNested() @Type(() => SocialsDto)
  socials?: SocialsDto;
}

export class SubmitVerificationDto {
  @ApiProperty({ example: 'Adaeze Chioma Obi', description: 'Full legal name; the payout bank account name must match it' })
  @IsString() @Length(3, 160)
  legalName!: string;

  @ApiPropertyOptional({ type: SocialsDto, description: 'Public social handles; only the keys sent change, "" or null removes one' })
  @IsOptional() @ValidateNested() @Type(() => SocialsDto)
  socials?: SocialsDto;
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
  @ApiPropertyOptional({ type: String, nullable: true, example: 'RCP_2x5j67tnnw1t98k', description: 'Paystack transfer recipient that payouts go to' })
  recipientCode!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, example: 'ACCT_8f4s1eq7ml6rlzj', description: 'Paystack settlement subaccount (instant settlement only)' })
  subaccountCode!: string | null;
  @ApiProperty() verifiedAt!: Date;
}

export class BankChangeRequestResponseDto {
  @ApiProperty({
    enum: ['LINKED', 'PENDING'],
    description: 'LINKED: first bank account, transfer recipient created and active now. PENDING: replaces an existing account; applies after admin approval.',
  })
  status!: 'LINKED' | 'PENDING';
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Set when status is PENDING' }) approvalId!: string | null;
  @ApiProperty() bankName!: string;
  @ApiProperty() accountNumberLast4!: string;
  @ApiProperty({ description: 'Account name as resolved by the bank' }) accountName!: string;
  @ApiProperty({ description: 'Whether the bank account name matches the host legal, display or organisation name' }) nameMatches!: boolean;
  @ApiPropertyOptional({ type: String, nullable: true, example: 'RCP_2x5j67tnnw1t98k', description: 'Paystack transfer recipient (set when status is LINKED)' })
  recipientCode!: string | null;
}

export class SharedAccountHostDto {
  @ApiProperty() hostId!: string;
  @ApiProperty() displayName!: string;
  @ApiPropertyOptional() organisationName?: string;
  @ApiProperty() suspended!: boolean;
}

export class BankReviewResponseDto {
  @ApiProperty({ enum: ['FLAGGED', 'CLEARED'], description: 'FLAGGED: payouts held until an admin clears it' }) status!: 'FLAGGED' | 'CLEARED';
  @ApiProperty({ enum: ['SHARED_BANK_ACCOUNT'] }) reason!: string;
  @ApiProperty({ type: [String] }) sharedWithHostIds!: string[];
  @ApiProperty() flaggedAt!: Date;
  @ApiPropertyOptional({ type: Date, nullable: true }) decidedAt!: Date | null;
  @ApiPropertyOptional({ type: String, nullable: true }) note!: string | null;
}

export class HostProfileResponseDto {
  @ApiProperty({ description: 'Host profile record id' }) id!: string;
  @ApiProperty({ description: "The host's user id. Use this (or hostId) in /hosts/{hostId}/... and /admin/hosts/{hostId}/... routes" }) userId!: string;
  @ApiProperty({ description: 'Same as userId: the id host routes and event hostId filters use' }) hostId!: string;
  @ApiProperty() displayName!: string;
  @ApiPropertyOptional() organisationName?: string;
  @ApiPropertyOptional() bio?: string;
  @ApiPropertyOptional() avatarUrl?: string;
  @ApiPropertyOptional() legalName?: string;
  @ApiProperty({ enum: HostVerificationStatus }) verificationStatus!: HostVerificationStatus;
  @ApiPropertyOptional({ nullable: true }) verificationNote?: string | null;
  @ApiProperty() isVerified!: boolean;
  @ApiPropertyOptional({ type: BankDetailsResponseDto, nullable: true }) bankDetails!: BankDetailsResponseDto | null;
  @ApiPropertyOptional({ type: String, nullable: true, example: 'RCP_2x5j67tnnw1t98k', description: 'Payout transfer recipient; a linked bank account is required to publish paid events' })
  recipientCode!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Settlement bank account name as resolved by the bank' }) accountName!: string | null;
  @ApiProperty({ type: SocialsResponseDto }) socials!: SocialsResponseDto;
  @ApiProperty({ description: 'Max capacity per ticket type for this host; null = no cap', nullable: true, type: Number })
  maxCapacityPerTicketType!: number | null;
  @ApiProperty() earlyPayoutEnabled!: boolean;
  @ApiPropertyOptional({ type: BankReviewResponseDto, nullable: true, description: 'Shared-bank-account review (finance view only)' })
  bankReview!: BankReviewResponseDto | null;
  @ApiPropertyOptional({ type: [SharedAccountHostDto], description: 'Admin list only (finance view): other hosts linked to the same bank account right now' })
  sharedBankAccountWith?: SharedAccountHostDto[];
  @ApiProperty({
    description: 'Instant settlement: the host\'s share of each sale settles straight to their bank (Paystack schedule, usually next business day) instead of escrow',
  })
  instantSettlement!: boolean;
  @ApiProperty() createdAt!: Date;
}

export class PublicHostProfileDto {
  @ApiProperty() hostId!: string;
  @ApiProperty() displayName!: string;
  @ApiPropertyOptional() organisationName?: string;
  @ApiPropertyOptional() bio?: string;
  @ApiPropertyOptional() avatarUrl?: string;
  @ApiProperty({ description: 'Verified host badge' }) isVerified!: boolean;
  @ApiProperty({ type: SocialsResponseDto }) socials!: SocialsResponseDto;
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
    socials: toSocialsResponse(profile.socials),
    memberSince: profile.createdAt,
  };
}

/** `includeFinance` = false redacts bank details (e.g. for support staff). */
export function toHostProfileResponse(profile: HostProfileDocument, capacityCap: number | null, includeFinance = true): HostProfileResponseDto {
  return {
    id: profile.id,
    userId: String(profile.userId),
    hostId: String(profile.userId),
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
            recipientCode: profile.bankDetails.recipientCode ?? null,
            subaccountCode: profile.bankDetails.subaccountCode ?? null,
            verifiedAt: profile.bankDetails.verifiedAt,
          }
        : null,
    recipientCode: includeFinance ? (profile.bankDetails?.recipientCode ?? null) : null,
    accountName: includeFinance ? (profile.bankDetails?.accountName ?? null) : null,
    socials: toSocialsResponse(profile.socials),
    maxCapacityPerTicketType: capacityCap,
    earlyPayoutEnabled: profile.earlyPayoutEnabled,
    instantSettlement: !!profile.instantSettlement,
    bankReview:
      includeFinance && profile.bankReview
        ? {
            status: profile.bankReview.status,
            reason: profile.bankReview.reason,
            sharedWithHostIds: (profile.bankReview.sharedWithHostIds ?? []).map(String),
            flaggedAt: profile.bankReview.flaggedAt,
            decidedAt: profile.bankReview.decidedAt ?? null,
            note: profile.bankReview.note ?? null,
          }
        : null,
    createdAt: profile.createdAt,
  };
}
