import crypto from 'crypto';

const RETRY_DELAYS_MS = [1000, 2000, 4000];
const MAX_ATTEMPTS = 3;

export interface WebhookPayload {
  jobId: string;
  status: string;
  resultUrl?: string;
  error?: { code: string; message: string };
  completedAt?: string;
  failedAt?: string;
}

function signPayload(body: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

/**
 * Envía el payload al webhookUrl firmado con HMAC-SHA256.
 * Cabeceras: X-Signature (firma del body), X-Timestamp (Unix segundos).
 * Reintenta hasta 3 veces (1s, 2s, 4s). No reintenta en 4xx; sí en 5xx y errores de red.
 */
export async function deliverWebhook(
  payload: WebhookPayload,
  webhookUrl: string,
  secret: string
): Promise<{ ok: true } | { ok: false; lastError?: string }> {
  const body = JSON.stringify(payload);

  let lastError: string | undefined;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = signPayload(body, secret);
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Signature': signature,
          'X-Timestamp': timestamp,
        },
        body,
      });

      if (res.status >= 400 && res.status < 500) {
        return { ok: false, lastError: `Client error ${res.status}` };
      }
      if (res.ok) {
        return { ok: true };
      }
      lastError = `HTTP ${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }

    if (attempt < MAX_ATTEMPTS - 1) {
      await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
    }
  }

  return { ok: false, lastError };
}
