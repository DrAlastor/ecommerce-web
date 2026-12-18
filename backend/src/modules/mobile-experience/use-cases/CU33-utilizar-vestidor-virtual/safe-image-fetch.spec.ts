import { describe, expect, it } from 'vitest';
import { isHostAllowed, isPrivateOrReservedIp, validateSafeImageUrl } from './safe-image-fetch.js';

describe('safe-image-fetch (SEC-03 SSRF protection)', () => {
  it('blocks private, loopback, link-local, metadata and IPv6 reserved addresses', () => {
    for (const ip of [
      '127.0.0.1',
      '10.0.0.5',
      '172.16.0.1',
      '192.168.1.10',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '::1',
      'fc00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
      '::ffff:169.254.169.254',
    ]) {
      expect(isPrivateOrReservedIp(ip)).toBe(true);
    }
    expect(isPrivateOrReservedIp('20.60.12.34')).toBe(false);
    expect(isPrivateOrReservedIp('151.101.1.140')).toBe(false);
  });

  it('enforces strict host allowlist', () => {
    expect(isHostAllowed('fashionstorestorages.blob.core.windows.net')).toBe(true);
    expect(isHostAllowed('images.unsplash.com')).toBe(true);
    expect(isHostAllowed('evil.example.com')).toBe(false);
    expect(isHostAllowed('sub.images.unsplash.com')).toBe(false);
    expect(isHostAllowed('a.cdn.test', ['*.cdn.test'])).toBe(true);
    expect(isHostAllowed('cdn.test', ['*.cdn.test'])).toBe(false);
  });

  it('rejects direct IPs, credentials, non-http schemes, unapproved hosts and private DNS resolutions', async () => {
    const publicDns = async () => [{ address: '20.60.12.34' }];
    const privateDns = async () => [{ address: '169.254.169.254' }];

    await expect(
      validateSafeImageUrl('http://169.254.169.254/latest/meta-data/', { resolveHost: publicDns }),
    ).rejects.toThrow();

    await expect(
      validateSafeImageUrl('https://user:pass@images.unsplash.com/photo.jpg', { resolveHost: publicDns }),
    ).rejects.toThrow();

    await expect(
      validateSafeImageUrl('file:///etc/passwd', { resolveHost: publicDns }),
    ).rejects.toThrow();

    await expect(
      validateSafeImageUrl('https://attacker.invalid/x.png', { resolveHost: publicDns }),
    ).rejects.toThrow();

    await expect(
      validateSafeImageUrl('https://fashionstorestorages.blob.core.windows.net/a.png', { resolveHost: privateDns }),
    ).rejects.toThrow();

    const ok = await validateSafeImageUrl(
      'https://fashionstorestorages.blob.core.windows.net/variantes/top.png',
      { resolveHost: publicDns },
    );
    expect(ok.hostname).toBe('fashionstorestorages.blob.core.windows.net');
  });
});
