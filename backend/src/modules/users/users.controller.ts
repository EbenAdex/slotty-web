import { Body, Controller, Get, Patch } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Model } from 'mongoose';
import { ApiEnvelope } from '../../common/decorators/api-envelope.decorator';
import { Authenticated, CurrentUser } from '../../common/decorators/auth.decorators';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { toUserResponse, UpdateProfileDto, UserResponseDto } from './dto/user.dto';
import { User } from './schemas/user.schema';
import { UsersService } from './users.service';

@ApiTags('Users')
@Authenticated()
@Controller('users/me')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    @InjectModel(User.name) private readonly userModel: Model<User>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get my profile' })
  @ApiEnvelope(UserResponseDto)
  async me(@CurrentUser() auth: AuthUser): Promise<UserResponseDto> {
    const user = await this.users.getActiveById(auth.id);
    const withHash = await this.userModel.findById(auth.id, { passwordHash: 1 }).select('+passwordHash').lean().exec();
    return toUserResponse(user, !!withHash?.passwordHash);
  }

  @Patch()
  @ApiOperation({ summary: 'Update my profile', description: 'Email and phone changes go through OTP verification endpoints under /auth.' })
  @ApiEnvelope(UserResponseDto)
  async update(@CurrentUser() auth: AuthUser, @Body() dto: UpdateProfileDto): Promise<UserResponseDto> {
    const user = await this.users.updateProfile(auth.id, { fullName: dto.fullName?.trim(), socials: dto.socials });
    const withHash = await this.userModel.findById(auth.id, { passwordHash: 1 }).select('+passwordHash').lean().exec();
    return toUserResponse(user, !!withHash?.passwordHash);
  }
}
