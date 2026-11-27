import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUrl, Matches, MaxLength, ValidateIf } from 'class-validator';

/**
 * Public social handles shown on user and host profiles so attendees can
 * check who is behind an event. Handles are stored bare (no "@", no URL);
 * the website is stored as a full http(s) URL.
 */
@Schema({ _id: false })
export class Socials {
  @Prop({ type: String, trim: true, maxlength: 60 }) instagram?: string | null;
  @Prop({ type: String, trim: true, maxlength: 60 }) twitter?: string | null;
  @Prop({ type: String, trim: true, maxlength: 60 }) tiktok?: string | null;
  @Prop({ type: String, trim: true, maxlength: 300 }) website?: string | null;
}
export const SocialsSchema = SchemaFactory.createForClass(Socials);

const HANDLE_HINT = 'a handle like @name or a profile link';
const isSet = (_: unknown, v: unknown) => v !== undefined && v !== null && v !== '';

/**
 * Accepts "@name", "name" or a profile URL on that platform. Send "" or null
 * to remove a handle; omitted keys are left unchanged.
 */
export class SocialsDto {
  @ApiPropertyOptional({ type: String, example: '@lagosjazz', nullable: true, description: `Instagram: ${HANDLE_HINT}. "" or null removes it.` })
  @IsOptional() @ValidateIf(isSet) @IsString() @MaxLength(200)
  @Matches(/^(?:https?:\/\/(?:www\.)?instagram\.com\/)?@?[A-Za-z0-9._]{1,30}\/?(?:\?.*)?$/, { message: `instagram must be ${HANDLE_HINT}` })
  instagram?: string | null;

  @ApiPropertyOptional({ type: String, example: '@lagosjazz', nullable: true, description: `X / Twitter: ${HANDLE_HINT}. "" or null removes it.` })
  @IsOptional() @ValidateIf(isSet) @IsString() @MaxLength(200)
  @Matches(/^(?:https?:\/\/(?:www\.)?(?:twitter|x)\.com\/)?@?[A-Za-z0-9_]{1,15}\/?(?:\?.*)?$/, { message: `twitter must be ${HANDLE_HINT}` })
  twitter?: string | null;

  @ApiPropertyOptional({ type: String, example: '@lagosjazz', nullable: true, description: `TikTok: ${HANDLE_HINT}. "" or null removes it.` })
  @IsOptional() @ValidateIf(isSet) @IsString() @MaxLength(200)
  @Matches(/^(?:https?:\/\/(?:www\.)?tiktok\.com\/)?@?[A-Za-z0-9._]{2,24}\/?(?:\?.*)?$/, { message: `tiktok must be ${HANDLE_HINT}` })
  tiktok?: string | null;

  @ApiPropertyOptional({ type: String, example: 'https://lagosjazz.ng', nullable: true, description: 'http(s) URL. "" or null removes it.' })
  @IsOptional() @ValidateIf(isSet) @IsString() @MaxLength(300)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'website must be a full http(s) URL' })
  website?: string | null;
}

export class SocialsResponseDto {
  @ApiPropertyOptional({ type: String, example: 'lagosjazz', nullable: true }) instagram!: string | null;
  @ApiPropertyOptional({ type: String, example: 'lagosjazz', nullable: true }) twitter!: string | null;
  @ApiPropertyOptional({ type: String, example: 'lagosjazz', nullable: true }) tiktok!: string | null;
  @ApiPropertyOptional({ type: String, example: 'https://lagosjazz.ng', nullable: true }) website!: string | null;
}

const SOCIAL_KEYS = ['instagram', 'twitter', 'tiktok', 'website'] as const;
type SocialKey = (typeof SOCIAL_KEYS)[number];

/** "https://instagram.com/name/?x" | "@name" | "name" -> "name". */
function bareHandle(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/[^/]+\//i, '')
    .replace(/[/?].*$/, '')
    .replace(/^@/, '');
}

/**
 * Turns a (validated) socials patch into `$set` / `$unset` paths under
 * `prefix`, so a partial update never wipes handles that were not sent.
 */
export function socialsUpdate(patch: SocialsDto | undefined, prefix = 'socials'): { $set: Record<string, string>; $unset: Record<string, ''> } {
  const $set: Record<string, string> = {};
  const $unset: Record<string, ''> = {};
  if (!patch) return { $set, $unset };
  for (const key of SOCIAL_KEYS) {
    const raw = patch[key];
    if (raw === undefined) continue;
    if (raw === null || raw.trim() === '') {
      $unset[`${prefix}.${key}`] = '';
      continue;
    }
    $set[`${prefix}.${key}`] = key === 'website' ? raw.trim() : bareHandle(raw);
  }
  return { $set, $unset };
}

/** Plain object for API responses (never spread the Mongoose subdocument). */
export function toSocialsResponse(socials: Partial<Record<SocialKey, string | null>> | null | undefined): SocialsResponseDto {
  return {
    instagram: socials?.instagram || null,
    twitter: socials?.twitter || null,
    tiktok: socials?.tiktok || null,
    website: socials?.website || null,
  };
}
