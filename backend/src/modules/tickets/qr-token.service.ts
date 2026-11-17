import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { hmacSha256, safeEqual, sha256Hex } from '../../common/utils/crypto.util';
import { AppConfig } from '../../config/configuration';

/**
 * QR payload format:  SLT1.<publicId>.<signature>
 *
 *  - publicId: random ticket identifier (not the database id), e.g. TKT-7K3M9QX2ABCD.
 *  - signature: HMAC-SHA256(QR_SIGNING_SECRET, "v1|publicId|nonce"), base64url, 32 chars.
 *
 * The payload contains no personal data. It cannot be guessed (random id +
 * 192-bit MAC) or altered (any change breaks the MAC). Because the per-ticket
 * nonce is part of the MAC, a leaked database alone is not enough to mint QR
 * codes, and rotating the nonce invalidates previously issued images.
 */
const PREFIX = 'SLT1';
const SIGNATURE_LENGTH = 32;
const PAYLOAD_RE = /^SLT1\.(TKT-[2-9A-HJ-NP-Z]{12})\.([A-Za-z0-9_-]{32})$/;

@Injectable()
export class QrTokenService {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  build(publicId: string, nonce: string): string {
    return `${PREFIX}.${publicId}.${this.sign(publicId, nonce)}`;
  }

  /** Format check only (no database). Returns null for anything malformed. */
  parse(payload: string): { publicId: string; signature: string } | null {
    const match = PAYLOAD_RE.exec(payload.trim());
    return match ? { publicId: match[1], signature: match[2] } : null;
  }

  verify(publicId: string, nonce: string, signature: string): boolean {
    return safeEqual(this.sign(publicId, nonce), signature);
  }

  /** Hash used in offline manifests: lets a device recognise a QR without being able to create one. */
  manifestHash(payload: string): string {
    return sha256Hex(payload.trim());
  }

  private sign(publicId: string, nonce: string): string {
    return hmacSha256(this.config.get('security', { infer: true }).qrSigningSecret, `v1|${publicId}|${nonce}`).slice(0, SIGNATURE_LENGTH);
  }
}
