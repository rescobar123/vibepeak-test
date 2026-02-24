import { Router, type Router as ExpressRouter } from 'express';
import callbackRouter from './callback';

const router: ExpressRouter = Router();

router.use('/callback', callbackRouter);

export default router;
