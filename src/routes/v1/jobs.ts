import { Router, type Request, type Response, type NextFunction, type Router as ExpressRouter } from 'express';
import * as jobsService from '../../services/jobs';

const router: ExpressRouter = Router();

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const idempotencyKey = req.headers['idempotency-key'] as string | undefined;
    const result = await jobsService.createJob(req.user!, req.body, idempotencyKey || null);
    if (result.ok) {
      res.status(202).json(result.data);
    } else {
      res.status(result.error.status).json({
        error: { code: result.error.code, message: result.error.message },
      });
    }
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await jobsService.getJobByUuid(req.user!, req.params.id);
    if (result.ok) {
      res.json(result.data);
    } else {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Job not found' } });
    }
  } catch (err) {
    next(err);
  }
});

export default router;
