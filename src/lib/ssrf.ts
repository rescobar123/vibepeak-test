/**
 * Validación anti-SSRF para URLs.
 * Bloquea: RFC 1918 (10.x, 172.16-31.x, 192.168.x), loopback (127.x), link-local (169.254.x).
 * Para webhookUrl además exige HTTPS.
 */
import { URL } from 'url';

const BLOCKED_PREFIXES = [
  '10.',           // 10.0.0.0/8
  '172.16.', '172.17.', '172.18.', '172.19.', '172.20.', '172.21.', '172.22.', '172.23.',
  '172.24.', '172.25.', '172.26.', '172.27.', '172.28.', '172.29.', '172.30.', '172.31.',  // 172.16.0.0/12
  '192.168.',      // 192.168.0.0/16
  '127.',          // loopback
  '169.254.',      // link-local
];

const LOCALHOST_NAMES = ['localhost', '::1', '0.0.0.0'];

function isBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (LOCALHOST_NAMES.includes(lower)) return true;
  if (lower.endsWith('.local')) return true;
  for (const prefix of BLOCKED_PREFIXES) {
    if (hostname.startsWith(prefix)) return true;
  }
  return false;
}

export interface SsrfError {
  code: string;
  message: string;
}

/**
 * Valida que la URL sea segura (no apunte a red privada/loopback).
 * Devuelve null si es válida, o un SsrfError si no.
 */
export function validateUrl(urlString: string): SsrfError | null {
  try {
    const url = new URL(urlString);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { code: 'INVALID_URL', message: 'URL must use http or https' };
    }
    const hostname = url.hostname.replace(/^\[|\]$/g, '');
    if (isBlockedHost(hostname)) {
      return { code: 'URL_NOT_ALLOWED', message: 'URL points to a private or internal address' };
    }
    return null;
  } catch {
    return { code: 'INVALID_URL', message: 'Invalid URL format' };
  }
}

/**
 * Valida URL para webhook: mismo chequeo anti-SSRF y además debe ser HTTPS.
 */
export function validateWebhookUrl(urlString: string): SsrfError | null {
  const err = validateUrl(urlString);
  if (err) return err;
  try {
    const url = new URL(urlString);
    if (url.protocol !== 'https:') {
      return { code: 'INVALID_WEBHOOK_URL', message: 'Webhook URL must use HTTPS' };
    }
    return null;
  } catch {
    return { code: 'INVALID_URL', message: 'Invalid URL format' };
  }
}
