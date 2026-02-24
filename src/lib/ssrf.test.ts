import { describe, it, expect } from 'vitest';
import { validateUrl, validateWebhookUrl } from './ssrf';

describe('validateUrl', () => {
  it('accepts public https URL', () => {
    expect(validateUrl('https://example.com/photo.jpg')).toBeNull();
    expect(validateUrl('https://api.github.com')).toBeNull();
  });

  it('accepts public http URL', () => {
    expect(validateUrl('http://example.com/image.jpg')).toBeNull();
  });

  it('rejects invalid URL format', () => {
    expect(validateUrl('not-a-url')).not.toBeNull();
    expect(validateUrl('')).not.toBeNull();
  });

  it('rejects non-http(s) protocol', () => {
    expect(validateUrl('file:///etc/passwd')).not.toBeNull();
  });

  it('rejects private RFC 1918 ranges', () => {
    expect(validateUrl('http://10.0.0.1/photo.jpg')).not.toBeNull();
    expect(validateUrl('http://192.168.1.1/image.jpg')).not.toBeNull();
    expect(validateUrl('http://172.16.0.1/resource')).not.toBeNull();
  });

  it('rejects loopback', () => {
    expect(validateUrl('http://127.0.0.1/')).not.toBeNull();
    expect(validateUrl('http://localhost/')).not.toBeNull();
  });

  it('rejects link-local', () => {
    expect(validateUrl('http://169.254.1.1/')).not.toBeNull();
  });
});

describe('validateWebhookUrl', () => {
  it('accepts https URL', () => {
    expect(validateWebhookUrl('https://cliente.com/webhook')).toBeNull();
  });

  it('rejects http (must be HTTPS)', () => {
    const result = validateWebhookUrl('http://cliente.com/webhook');
    expect(result).not.toBeNull();
    expect(result?.code).toBe('INVALID_WEBHOOK_URL');
  });

  it('rejects private addresses (same as validateUrl)', () => {
    expect(validateWebhookUrl('https://192.168.1.1/cb')).not.toBeNull();
  });
});
