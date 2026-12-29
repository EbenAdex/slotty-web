import { Body, Controller, Global, HttpStatus, Injectable, Module, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { createHash } from 'crypto';
import { IsIn } from 'class-validator';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { Authenticated, CurrentUser } from '../../common/decorators/auth.decorators';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { AppConfig } from '../../config/configuration';

const FOLDERS = ['events', 'avatars', 'banners'] as const;
type UploadFolder = (typeof FOLDERS)[number];

export class UploadSignatureRequestDto {
  @ApiProperty({ enum: FOLDERS })
  @IsIn(FOLDERS)
  folder!: UploadFolder;
}

export class UploadSignatureDto {
  @ApiProperty({ example: 'https://api.cloudinary.com/v1_1/slotty/image/upload' }) uploadUrl!: string;
  @ApiProperty() apiKey!: string;
  @ApiProperty() timestamp!: number;
  @ApiProperty() signature!: string;
  @ApiProperty({ example: 'slotty/events/665f1c2a9b1e8a0012345678' }) folder!: string;
  @ApiProperty({ example: 'jpg,jpeg,png,webp', description: 'Informational: do NOT send it to Cloudinary (it is not signed). Enforced when the URL is saved.' }) allowedFormats!: string;
  @ApiProperty({ example: 8_000_000 }) maxFileSizeBytes!: number;
}

/**
 * Storage abstraction. Images are uploaded straight from the browser to
 * Cloudinary with a short-lived signature, so file bytes never pass through
 * the API. Image URLs saved on events are then checked to come from our
 * own Cloudinary account (no hotlinking arbitrary or tracking URLs).
 */
@Injectable()
export class UploadsService {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  get isConfigured(): boolean {
    const c = this.config.get('cloudinary', { infer: true });
    return !!(c.cloudName && c.apiKey && c.apiSecret);
  }

  createSignature(userId: string, folder: UploadFolder): UploadSignatureDto {
    const c = this.config.get('cloudinary', { infer: true });
    if (!c.cloudName || !c.apiKey || !c.apiSecret) {
      throw new AppException(ErrorCode.ServiceUnavailable, 'Image uploads are not configured', HttpStatus.SERVICE_UNAVAILABLE);
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const fullFolder = `slotty/${folder}/${userId}`;
    const allowedFormats = 'jpg,jpeg,png,webp';
    // Cloudinary signature: SHA-1 of the alphabetically sorted params + API secret.
    // Only the params the client actually sends may be signed (folder, timestamp),
    // or Cloudinary rejects the upload with "Invalid Signature". Formats are
    // enforced when the image URL is saved (assertTrustedImageUrl).
    const params: Record<string, string | number> = { folder: fullFolder, timestamp };
    const toSign = Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&');
    const signature = createHash('sha1').update(`${toSign}${c.apiSecret}`).digest('hex');
    return {
      uploadUrl: `https://api.cloudinary.com/v1_1/${c.cloudName}/image/upload`,
      apiKey: c.apiKey,
      timestamp,
      signature,
      folder: fullFolder,
      allowedFormats,
      maxFileSizeBytes: 8_000_000,
    };
  }

  /** Accepts only HTTPS URLs from our Cloudinary account when Cloudinary is configured. */
  assertTrustedImageUrl(url: string | undefined | null, field = 'image'): void {
    if (!url) return;
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw AppException.badRequest(ErrorCode.ValidationFailed, `${field} must be a valid URL`);
    }
    if (parsed.protocol !== 'https:') throw AppException.badRequest(ErrorCode.ValidationFailed, `${field} must use https`);
    const { cloudName } = this.config.get('cloudinary', { infer: true });
    if (cloudName && !(parsed.hostname === 'res.cloudinary.com' && parsed.pathname.startsWith(`/${cloudName}/`))) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, `${field} must be uploaded through Slotty`);
    }
    if (cloudName && !/^\/[^/]+\/image\/upload\/.+\.(jpe?g|png|webp)$/i.test(parsed.pathname)) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, `${field} must be a JPG, PNG or WebP image`);
    }
    if (!cloudName && this.config.get('isProduction', { infer: true })) {
      throw new AppException(ErrorCode.ServiceUnavailable, 'Image storage is not configured', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }
}

@ApiTags('Uploads')
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Authenticated()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('signature')
  @ApiOperation({ summary: 'Get a signed direct-upload ticket for an image', description: 'Upload the file to `uploadUrl` with these fields, then save the returned `secure_url`.' })
  @ApiEnvelope(UploadSignatureDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.SERVICE_UNAVAILABLE)
  sign(@CurrentUser() user: AuthUser, @Body() dto: UploadSignatureRequestDto): UploadSignatureDto {
    return this.uploads.createSignature(user.id, dto.folder);
  }
}

@Global()
@Module({ controllers: [UploadsController], providers: [UploadsService], exports: [UploadsService] })
export class UploadsModule {}
