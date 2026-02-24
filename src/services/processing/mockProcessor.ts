import type { ProcessingBackend, ProcessingPayload } from './types';

const FAIL_RATE = 0.2;
const MIN_DELAY_MS = 3000;
const MAX_DELAY_MS = 5000;

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Mock que simula 3-5 s de procesamiento y ~20% de fallos.
 * Llama al callback con POST cuando termina.
 */
export function createMockProcessor(): ProcessingBackend {
  return {
    async submit(jobId: string, _payload: ProcessingPayload, callbackUrl: string): Promise<void> {
      const delayMs = randomBetween(MIN_DELAY_MS, MAX_DELAY_MS);
      await delay(delayMs);

      const failed = Math.random() < FAIL_RATE;
      const body = failed
        ? {
            jobId,
            status: 'failed' as const,
            error: {
              code: 'PROCESSING_FAILED',
              message: 'Image processing failed after maximum retries',
            },
          }
        : {
            jobId,
            status: 'completed' as const,
            resultUrl: 'https://storage.example.com/resultado.jpg',
          };

      try {
        const res = await fetch(callbackUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          console.error(`[mockProcessor] callback failed: ${res.status} ${res.statusText}`);
        }
      } catch (err) {
        console.error('[mockProcessor] callback request failed', err);
      }
    },
  };
}
