import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, IsString, Length, ValidateNested } from 'class-validator';
import { Role, UserStatus } from '../../../common/enums';
import { SocialsDto, SocialsResponseDto, toSocialsResponse } from '../../../common/socials';
import { UserDocument } from '../schemas/user.schema';

export class UserResponseDto {
  @ApiProperty({ example: '665f1c2a9b1e8a0012345678' }) id!: string;
  @ApiPropertyOptional({ example: 'Ada Obi' }) fullName?: string;
  @ApiPropertyOptional({ example: 'ada@example.com', nullable: true }) email!: string | null;
  @ApiPropertyOptional({ example: '+2348031234567', nullable: true }) phone!: string | null;
  @ApiProperty() emailVerified!: boolean;
  @ApiProperty() phoneVerified!: boolean;
  @ApiProperty() hasPassword!: boolean;
  @ApiProperty({ enum: Role, isArray: true }) roles!: Role[];
  @ApiProperty({ enum: UserStatus }) status!: UserStatus;
  @ApiProperty({ type: SocialsResponseDto }) socials!: SocialsResponseDto;
  @ApiProperty() createdAt!: Date;
}

export function toUserResponse(user: UserDocument, hasPassword = false): UserResponseDto {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email ?? null,
    phone: user.phone ?? null,
    emailVerified: !!user.emailVerifiedAt,
    phoneVerified: !!user.phoneVerifiedAt,
    hasPassword,
    roles: user.roles,
    status: user.status,
    socials: toSocialsResponse(user.socials),
    createdAt: user.createdAt,
  };
}

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Ada Obi' })
  @IsOptional() @IsString() @Length(2, 120)
  fullName?: string;

  @ApiPropertyOptional({ type: SocialsDto, description: 'Partial update: only the keys sent change; "" or null removes a handle' })
  @IsOptional() @ValidateNested() @Type(() => SocialsDto)
  socials?: SocialsDto;
}
