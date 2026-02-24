import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import db from '../db/knex';
import type { AuthUser } from '../types';

/**
 * Valida Bearer token: hash SHA-256 del token contra users.key_hash.
 * Carga usuario con su plan (max_concurrent_jobs) y adjunta req.user.
 */
export function auth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Missing or invalid Authorization header' } });
    return;
  }

  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Missing Bearer token' } });
    return;
  }

  const keyHash = crypto.createHash('sha256').update(token).digest('hex');

  db('users')
    .select(
      'users.id',
      'users.uuid',
      'users.plan_id as planId',
      'users.credits',
      'users.key_secret as keySecret',
      'plans.max_concurrent_jobs as maxConcurrentJobs'
    )
    .join('plans', 'users.plan_id', 'plans.id')
    .where('users.key_hash', keyHash)
    .first()
    .then((row) => {
      if (!row) {
        res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid API key' } });
        return;
      }
      req.user = row as AuthUser;
      next();
    })
    .catch((err) => {
      next(err);
    });
}
