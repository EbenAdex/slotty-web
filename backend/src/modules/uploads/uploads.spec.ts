import { createHash } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../../config/configuration';
import { UploadsService } from './uploads.module';

describe('UploadsService (Cloudinary)', () => {
  const values: Record<string, unknown> = {
    cloudinary: { cloudName: 'slotty-test', apiKey: '123', apiSecret: 'shh' },
    isProduction: true,
  };
  const service = new UploadsService({ get: (k: string) => values[k] } as unknown as ConfigService<AppConfig, true>);

  it('signs exactly the params the client sends (folder, timestamp), as Cloudinary verifies them', () => {
    const sig = service.createSignature('user1', 'events');
    // Cloudinary: sha1 of the sorted params it receives (except file, api_key, signature) + secret.
    const expected = createHash('sha1').update(`folder=${sig.folder}&timestamp=${sig.timestamp}shh`).digest('hex');
    expect(sig.signature).toBe(expected);
    expect(sig.uploadUrl).toBe('https://api.cloudinary.com/v1_1/slotty-test/image/upload');
  });

  it('only accepts JPG, PNG or WebP images from our Cloudinary account', () => {
    expect(() => service.assertTrustedImageUrl('https://res.cloudinary.com/slotty-test/image/upload/v1/slotty/events/u/a.jpg')).not.toThrow();
    expect(() => service.assertTrustedImageUrl('https://res.cloudinary.com/slotty-test/image/upload/v1/x.webp')).not.toThrow();
    expect(() => service.assertTrustedImageUrl('https://res.cloudinary.com/slotty-test/image/upload/v1/x.svg')).toThrow();
    expect(() => service.assertTrustedImageUrl('https://res.cloudinary.com/slotty-test/raw/upload/v1/x.jpg')).toThrow();
    expect(() => service.assertTrustedImageUrl('https://res.cloudinary.com/other/image/upload/v1/x.jpg')).toThrow();
  });
});
