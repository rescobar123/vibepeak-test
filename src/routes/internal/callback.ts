import { Router, type Request, type Response, type NextFunction, type Router as ExpressRouter } from 'express';
import * as jobsService from '../../services/jobs';

const router: ExpressRouter = Router();

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await jobsService.handleProcessingCallback(req.body);
    if (result.ok) {
      res.status(200).json({ ok: true });
    } else {
      res.status(result.status).json({ error: { code: 'NOT_FOUND', message: 'Job not found' } });
    }
  } catch (err) {
    next(err);
  }
});

export default router;
