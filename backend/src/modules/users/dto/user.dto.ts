import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';
import { Role, UserStatus } from '../../../common/enums';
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
    createdAt: user.createdAt,
  };
}

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Ada Obi' })
  @IsOptional() @IsString() @Length(2, 120)
  fullName?: string;
}
