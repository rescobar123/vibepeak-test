import { Router, type Router as ExpressRouter } from 'express';
import healthRouter from './health';
import v1Router from './v1';
import internalRouter from './internal';

const router: ExpressRouter = Router();

router.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'vibepeak-api-gateway' });
});
router.use('/health', healthRouter);
router.use('/v1', v1Router);
router.use('/internal', internalRouter);

export default router;
