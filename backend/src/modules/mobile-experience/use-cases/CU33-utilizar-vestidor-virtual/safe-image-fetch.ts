import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const DEFAULT_ALLOWED_IMAGE_HOSTS = [
  'fashionstorestorages.blob.core.windows.net',
  'images.unsplash.com',
  'cdn.fashionstore.bo',
];

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_REDIRECTS = 3;

export function getAllowedImageHosts(): string[] {
  const extra = (process.env.GARMENT_IMAGE_ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_ALLOWED_IMAGE_HOSTS, ...extra]));
}

export function isHostAllowed(hostname: string, allowlist: string[] = getAllowedImageHosts()): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/\.$/, '');
  return allowlist.some((pattern) => {
    const p = pattern.trim().toLowerCase().replace(/\.$/, '');
    if (p.startsWith('*.')) {
      const suffix = p.slice(1); // ".example.com"
      return normalized.endsWith(suffix) && normalized.length > suffix.length;
    }
    return normalized === p;
  });
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase();
  const version = isIP(cleaned);

  if (version === 4) {
    const parts = cleaned.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / IMDS
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (version === 6) {
    if (cleaned === '::' || cleaned === '::1') return true;
    if (cleaned.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(cleaned.slice('::ffff:'.length));
    }
    if (cleaned.startsWith('fc') || cleaned.startsWith('fd')) return true; // ULA fc00::/7
    if (/^fe[89ab]/.test(cleaned)) return true; // link-local fe80::/10
    if (cleaned.startsWith('ff')) return true; // multicast ff00::/8
    return false;
  }

  return true;
}

export async function validateSafeImageUrl(
  rawUrl: string,
  options?: { allowlist?: string[]; resolveHost?: (hostname: string) => Promise<Array<{ address: string }>> },
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL de imagen inválida');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Solo se permiten URLs HTTP/HTTPS');
  }

  if (parsed.username || parsed.password) {
    throw new Error('La URL no puede incluir credenciales');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || isIP(hostname) !== 0) {
    throw new Error('No se permiten direcciones IP directas');
  }

  if (!isHostAllowed(hostname, options?.allowlist)) {
    throw new Error('Dominio de imagen no autorizado');
  }

  const resolver = options?.resolveHost ?? ((host: string) => lookup(host, { all: true }));
  const records = await resolver(hostname);
  if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new Error('El destino resuelve a una dirección IP no permitida');
  }

  return parsed;
}

export async function safeFetchGarmentImage(
  rawUrl: string,
  timeoutMs: number = 15000,
): Promise<{ buffer: Buffer; contentType: string }> {
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validatedUrl = await validateSafeImageUrl(currentUrl);
    const upstream = await fetch(validatedUrl.toString(), {
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get('location');
      if (!location || hop === MAX_REDIRECTS) {
        throw new Error('Redirección no permitida al descargar la imagen');
      }
      currentUrl = new URL(location, validatedUrl).toString();
      continue;
    }

    if (!upstream.ok) {
      const err = new Error(`Upstream HTTP ${upstream.status}`) as Error & { status?: number };
      err.status = upstream.status;
      throw err;
    }

    const rawContentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!rawContentType.startsWith('image/') || rawContentType === 'image/svg+xml') {
      throw new Error('El recurso remoto no es una imagen rasterizada válida');
    }

    const contentLength = Number(upstream.headers.get('content-length') || '0');
    if (contentLength > MAX_IMAGE_BYTES) {
      throw new Error('La imagen excede el tamaño máximo permitido');
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.byteLength > MAX_IMAGE_BYTES) {
      throw new Error('La imagen excede el tamaño máximo permitido');
    }

    return { buffer: buf, contentType: rawContentType };
  }

  throw new Error('Demasiadas redirecciones al descargar la imagen');
}
