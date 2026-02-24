import { Router, type Router as ExpressRouter } from 'express';

const router: ExpressRouter = Router();

router.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'vibepeak-api-gateway' });
});

export default router;
