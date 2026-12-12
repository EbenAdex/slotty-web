import { Body, Controller, Get, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { Authenticated, CurrentUser, Public, Roles } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { Role } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import {
  BankChangeRequestResponseDto,
  BankDetailsDto,
  BankDto,
  HostProfileResponseDto,
  OnboardHostDto,
  PublicHostProfileDto,
  SubmitVerificationDto,
  toHostProfileResponse,
  toPublicHostProfile,
  UpdateHostProfileDto,
} from './dto/host.dto';
import { HostsService } from './hosts.service';

@ApiTags('Hosts')
@Controller('hosts')
export class HostsController {
  constructor(private readonly hosts: HostsService) {}

  @Authenticated()
  @Post('onboard')
  @ApiOperation({ summary: 'Become a host', description: 'Requires a verified email and phone on the account.' })
  @ApiEnvelope(HostProfileResponseDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.UNPROCESSABLE_ENTITY)
  async onboard(@CurrentUser() user: AuthUser, @Body() dto: OnboardHostDto): Promise<ApiResult<HostProfileResponseDto>> {
    const profile = await this.hosts.onboard(user.id, dto);
    return new ApiResult(toHostProfileResponse(profile, await this.hosts.capacityCapFor(profile)), 'Welcome to Slotty hosting');
  }

  @Roles(Role.Host)
  @Get('me')
  @ApiOperation({ summary: 'My host profile' })
  @ApiEnvelope(HostProfileResponseDto)
  async me(@CurrentUser() user: AuthUser): Promise<HostProfileResponseDto> {
    const profile = await this.hosts.getByUserId(user.id);
    return toHostProfileResponse(profile, await this.hosts.capacityCapFor(profile));
  }

  @Roles(Role.Host)
  @Patch('me')
  @ApiOperation({ summary: 'Update my host profile' })
  @ApiEnvelope(HostProfileResponseDto)
  async update(@CurrentUser() user: AuthUser, @Body() dto: UpdateHostProfileDto): Promise<HostProfileResponseDto> {
    const profile = await this.hosts.update(user.id, dto);
    return toHostProfileResponse(profile, await this.hosts.capacityCapFor(profile));
  }

  @Roles(Role.Host)
  @Post('me/verification')
  @ApiOperation({ summary: 'Submit identity for verification', description: 'Admins review and grant the verified badge.' })
  @ApiEnvelope(HostProfileResponseDto, { status: HttpStatus.CREATED })
  async submitVerification(@CurrentUser() user: AuthUser, @Body() dto: SubmitVerificationDto): Promise<HostProfileResponseDto> {
    const profile = await this.hosts.submitVerification(user.id, dto.legalName, dto.socials);
    return toHostProfileResponse(profile, await this.hosts.capacityCapFor(profile));
  }

  @Roles(Role.Host)
  @Get('banks')
  @ApiOperation({ summary: 'List Nigerian banks for payout setup' })
  @ApiEnvelope(BankDto, { isArray: true })
  listBanks(): Promise<BankDto[]> {
    return this.hosts.listBanks();
  }

  @Roles(Role.Host)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('me/bank-account')
  @ApiOperation({
    summary: 'Link (or change) the settlement bank account',
    description:
      'Resolves the NUBAN with the bank via Paystack; the account name must match your legal, display or organisation name. ' +
      'First account: a Paystack transfer recipient is created immediately (status LINKED); post-event payouts for all your events go to it. ' +
      'Replacing an existing account: status PENDING until an admin approves the change.',
  })
  @ApiEnvelope(BankChangeRequestResponseDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.UNPROCESSABLE_ENTITY)
  requestBankChange(@CurrentUser() user: AuthUser, @Body() dto: BankDetailsDto): Promise<BankChangeRequestResponseDto> {
    return this.hosts.requestBankDetailsChange(user.id, dto.bankCode, dto.accountNumber);
  }

  @Public()
  @Get(':hostId/profile')
  @ApiOperation({ summary: 'Public host profile (with verified badge)' })
  @ApiEnvelope(PublicHostProfileDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  async publicProfile(@Param('hostId', ParseObjectIdPipe) hostId: string): Promise<PublicHostProfileDto> {
    return toPublicHostProfile(await this.hosts.getByUserId(hostId));
  }
}
