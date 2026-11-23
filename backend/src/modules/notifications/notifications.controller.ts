import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { Public } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { NotificationsService } from './notifications.service';

class UnsubscribeDto {
  @ApiProperty({ description: 'Token from the unsubscribe link in a host message email' })
  @IsString() @MaxLength(200)
  token!: string;
}

@ApiTags('Notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Public()
  @Post('unsubscribe')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Unsubscribe from a host's attendee messages", description: 'Supports RFC 8058 one-click unsubscribe.' })
  @ApiEnvelope(null)
  @ApiErrors(HttpStatus.BAD_REQUEST)
  async unsubscribe(@Body() dto: UnsubscribeDto): Promise<ApiResult<null>> {
    const ok = await this.notifications.unsubscribe(dto.token);
    if (!ok) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Invalid unsubscribe link');
    return new ApiResult(null, 'You will no longer receive messages from this host');
  }
}
