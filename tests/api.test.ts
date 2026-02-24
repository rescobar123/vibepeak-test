/**
 * Tests de integración: API con auth y jobs.
 * Requieren: Postgres corriendo, migraciones y seed ejecutados (pnpm run migrate:latest && pnpm run seed:run).
 * Usuarios seed: pk_test_12345 (basic, 1 job), pk_pro_67890 (pro, 5 jobs).
 */
import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import app from '../src/app';

vi.mock('../src/services/processing', () => ({
  getProcessor: () => ({ submit: () => Promise.resolve() }),
}));

describe('API', () => {
  const basicToken = 'pk_test_12345';
  const proToken = 'pk_pro_67890';

  describe('Auth', () => {
    it('returns 401 without Authorization header', async () => {
      const res = await request(app)
        .post('/v1/jobs')
        .send({ imageUrl: 'https://example.com/photo.jpg' });
      expect(res.status).toBe(401);
      expect(res.body.error?.code).toBe('UNAUTHORIZED');
    });

    it('returns 401 with invalid token', async () => {
      const res = await request(app)
        .post('/v1/jobs')
        .set('Authorization', 'Bearer invalid-key')
        .send({ imageUrl: 'https://example.com/photo.jpg' });
      expect(res.status).toBe(401);
      expect(res.body.error?.code).toBe('UNAUTHORIZED');
    });
  });

  describe('POST /v1/jobs', () => {
    it('returns same response for same Idempotency-Key (no double charge)', async () => {
      const key = `idem-${Date.now()}`;
      const body = { imageUrl: 'https://example.com/idem.jpg' };
      const res1 = await request(app)
        .post('/v1/jobs')
        .set('Authorization', `Bearer ${proToken}`)
        .set('Idempotency-Key', key)
        .send(body);
      expect(res1.status).toBe(202);
      const jobId1 = res1.body.jobId;

      const res2 = await request(app)
        .post('/v1/jobs')
        .set('Authorization', `Bearer ${proToken}`)
        .set('Idempotency-Key', key)
        .send(body);
      expect(res2.status).toBe(202);
      expect(res2.body.jobId).toBe(jobId1);
    });

    it('returns 202 with jobId and statusUrl when valid', async () => {
      const res = await request(app)
        .post('/v1/jobs')
        .set('Authorization', `Bearer ${proToken}`)
        .send({ imageUrl: 'https://example.com/photo.jpg' });
      expect(res.status).toBe(202);
      expect(res.body).toHaveProperty('jobId');
      expect(res.body).toHaveProperty('status', 'QUEUED');
      expect(res.body).toHaveProperty('statusUrl');
      expect(res.body.statusUrl).toContain(res.body.jobId);
      expect(res.body).toHaveProperty('createdAt');
    });

    it('returns 400 for SSRF (private URL)', async () => {
      const res = await request(app)
        .post('/v1/jobs')
        .set('Authorization', `Bearer ${proToken}`)
        .send({ imageUrl: 'http://192.168.1.1/photo.jpg' });
      expect(res.status).toBe(400);
      expect(res.body.error?.code).toBe('URL_NOT_ALLOWED');
    });

    it('returns 400 when webhookUrl is not HTTPS', async () => {
      const res = await request(app)
        .post('/v1/jobs')
        .set('Authorization', `Bearer ${proToken}`)
        .send({
          imageUrl: 'https://example.com/photo.jpg',
          webhookUrl: 'http://cliente.com/webhook',
        });
      expect(res.status).toBe(400);
      expect(res.body.error?.code).toBe('INVALID_WEBHOOK_URL');
    });

    it('returns 429 when concurrency limit exceeded (basic plan = 1 job)', async () => {
      await request(app)
        .post('/v1/jobs')
        .set('Authorization', `Bearer ${basicToken}`)
        .send({ imageUrl: 'https://example.com/first.jpg' });
      const res = await request(app)
        .post('/v1/jobs')
        .set('Authorization', `Bearer ${basicToken}`)
        .send({ imageUrl: 'https://example.com/second.jpg' });
      expect(res.status).toBe(429);
      expect(res.body.error?.code).toBe('TOO_MANY_JOBS');
    });
  });

  describe('GET /v1/jobs/:id', () => {
    it('returns 404 for non-existent job', async () => {
      const res = await request(app)
        .get('/v1/jobs/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${proToken}`);
      expect(res.status).toBe(404);
      expect(res.body.error?.code).toBe('NOT_FOUND');
    });

    it('returns 200 with job when it exists and belongs to user', async () => {
      const createRes = await request(app)
        .post('/v1/jobs')
        .set('Authorization', `Bearer ${proToken}`)
        .send({ imageUrl: 'https://example.com/photo.jpg' });
      expect(createRes.status).toBe(202);
      const jobId = createRes.body.jobId;

      const getRes = await request(app)
        .get(`/v1/jobs/${jobId}`)
        .set('Authorization', `Bearer ${proToken}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.jobId).toBe(jobId);
      expect(getRes.body.status).toBe('QUEUED');
      expect(getRes.body).toHaveProperty('createdAt');
    });
  });
});
