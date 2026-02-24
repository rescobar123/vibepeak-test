import db from '../db/knex';
import { getProcessor } from './processing';
import { validateUrl, validateWebhookUrl } from '../lib/ssrf';
import { config } from '../config';
import type { AuthUser } from '../types';
import { JOB_STATUS } from '../types/job';
import { deliverWebhook } from './webhook';

export interface CreateJobBody {
  imageUrl: string;
  webhookUrl?: string;
  options?: Record<string, string>;
}

export interface CreateJobResult {
  jobId: string;
  status: string;
  statusUrl: string;
  createdAt: string;
}

export type CreateJobError =
  | { status: 400; code: string; message: string }
  | { status: 402; code: string; message: string }
  | { status: 429; code: string; message: string }
  | { status: 503; code: string; message: string };

export async function createJob(
  user: AuthUser,
  body: CreateJobBody,
  idempotencyKey: string | null
): Promise<{ ok: true; data: CreateJobResult } | { ok: false; error: CreateJobError }> {
  const { imageUrl, webhookUrl, options } = body;

  if (!imageUrl || typeof imageUrl !== 'string') {
    return { ok: false, error: { status: 400, code: 'VALIDATION_ERROR', message: 'imageUrl is required' } };
  }

  const ssrfImage = validateUrl(imageUrl);
  if (ssrfImage) {
    return { ok: false, error: { status: 400, code: ssrfImage.code, message: ssrfImage.message } };
  }

  if (webhookUrl !== undefined && webhookUrl !== null && webhookUrl !== '') {
    const ssrfWebhook = validateWebhookUrl(webhookUrl);
    if (ssrfWebhook) {
      return { ok: false, error: { status: 400, code: ssrfWebhook.code, message: ssrfWebhook.message } };
    }
  }

  if (idempotencyKey) {
    const cached = await db('idempotency_cache')
      .where({ idempotency_key: idempotencyKey, user_id: user.id })
      .first();
    if (cached) {
      const data = cached.response_body as CreateJobResult;
      return { ok: true, data };
    }
  }

  if (user.credits < 1) {
    return { ok: false, error: { status: 402, code: 'INSUFFICIENT_CREDITS', message: 'Insufficient credits' } };
  }

  const activeCount = await db('jobs')
    .where('user_id', user.id)
    .whereIn('status', [JOB_STATUS.QUEUED, JOB_STATUS.PROCESSING])
    .count('id as count')
    .first();
  const count = Number((activeCount as { count: string }).count);
  if (count >= user.maxConcurrentJobs) {
    return {
      ok: false,
      error: {
        status: 429,
        code: 'TOO_MANY_JOBS',
        message: `Concurrency limit exceeded. Maximum ${user.maxConcurrentJobs} job(s) at a time.`,
      },
    };
  }

  const trx = await db.transaction();
  try {
    await trx('users').where('id', user.id).decrement('credits', 1);

    const [job] = await trx('jobs')
      .insert({
        user_id: user.id,
        status: JOB_STATUS.QUEUED,
        image_url: imageUrl,
        webhook_url: webhookUrl || null,
        options: options ? JSON.stringify(options) : null,
      })
      .returning(['uuid', 'created_at']);

    await trx.commit();
    const jobId = `job_${job.uuid}`;
    const createdAt = toISO(new Date(job.created_at)) ?? new Date().toISOString();
    const statusUrl = `/v1/jobs/${jobId}`;
    const response: CreateJobResult = { jobId, status: JOB_STATUS.QUEUED, statusUrl, createdAt };

    try {
      const processor = getProcessor();
      const callbackUrl = `${config.callbackBaseUrl}/internal/callback`;
      await processor.submit(jobId, { imageUrl, webhookUrl, options }, callbackUrl);
    } catch {
      await db('users').where('id', user.id).increment('credits', 1);
      return {
        ok: false,
        error: { status: 503, code: 'DISPATCH_FAILED', message: 'Failed to dispatch job' },
      };
    }

    if (idempotencyKey) {
      await db('idempotency_cache').insert({
        idempotency_key: idempotencyKey,
        user_id: user.id,
        response_body: response,
      });
    }

    return { ok: true, data: response };
  } catch {
    await trx.rollback();
    await db('users').where('id', user.id).increment('credits', 1);
    return {
      ok: false,
      error: { status: 503, code: 'DISPATCH_FAILED', message: 'Failed to dispatch job' },
    };
  }
}

export async function getJobByUuid(
  user: AuthUser,
  jobUuid: string
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: 404 }> {
  const uuid = jobUuid.startsWith('job_') ? jobUuid.slice(4) : jobUuid;
  const job = await db('jobs')
    .where('uuid', uuid)
    .where('user_id', user.id)
    .first();

  if (!job) {
    return { ok: false, status: 404 };
  }

  const base: Record<string, unknown> = {
    jobId: `job_${job.uuid}`,
    status: job.status,
  };

  if (job.status === JOB_STATUS.QUEUED || job.status === JOB_STATUS.PROCESSING) {
    base.createdAt = job.created_at ? toISO(new Date(job.created_at)) : undefined;
  } else if (job.status === JOB_STATUS.COMPLETED) {
    base.resultUrl = job.result_url;
    base.completedAt = job.completed_at ? toISO(new Date(job.completed_at)) : undefined;
  } else if (job.status === JOB_STATUS.FAILED) {
    base.error = job.error as object | undefined;
    base.failedAt = job.failed_at ? toISO(new Date(job.failed_at)) : undefined;
  }

  return { ok: true, data: base };
}

export interface CallbackBody {
  jobId: string;
  status: typeof JOB_STATUS.COMPLETED | typeof JOB_STATUS.FAILED;
  resultUrl?: string;
  error?: { code: string; message: string };
}

function toISO(date: Date | string | null): string | undefined {
  if (date == null) return undefined;
  return new Date(date).toISOString();
}

export async function handleProcessingCallback(body: CallbackBody): Promise<{ ok: true } | { ok: false; status: number }> {
  const { jobId, status, resultUrl, error } = body;
  const uuid = jobId.startsWith('job_') ? jobId.slice(4) : jobId;
  const job = await db('jobs').where('uuid', uuid).first();
  if (!job) {
    return { ok: false, status: 404 };
  }

  if (status === JOB_STATUS.COMPLETED) {
    await db('jobs')
      .where('uuid', uuid)
      .update({ status: JOB_STATUS.COMPLETED, result_url: resultUrl || null, completed_at: db.fn.now() });
  } else {
    await db('jobs')
      .where('uuid', uuid)
      .update({ status: JOB_STATUS.FAILED, error: error ? JSON.stringify(error) : null, failed_at: db.fn.now() });
  }

  if (job.webhook_url) {
    const updated = await db('jobs').where('uuid', uuid).first();
    const user = await db('users').where('id', job.user_id).select('key_secret').first();
    if (updated && user?.key_secret) {
      let parsedError: { code: string; message: string } | undefined;
      if (updated.error) {
        try {
          parsedError = JSON.parse(updated.error) as { code: string; message: string };
        } catch {
          parsedError = undefined;
        }
      }
      const payload = {
        jobId: `job_${updated.uuid}`,
        status: updated.status,
        ...(updated.result_url && { resultUrl: updated.result_url }),
        ...(parsedError && { error: parsedError }),
        ...(updated.completed_at && { completedAt: toISO(updated.completed_at) }),
        ...(updated.failed_at && { failedAt: toISO(updated.failed_at) }),
      };
      const result = await deliverWebhook(payload, job.webhook_url, user.key_secret);
      if (!result.ok) {
        console.error('[webhook] delivery failed:', result.lastError);
      }
    }
  }

  return { ok: true };
}
