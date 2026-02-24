import { Router } from 'express';
import { auth } from '../../middleware';
import jobsRouter from './jobs';

const router: ReturnType<typeof Router> = Router();

router.use(auth);

router.use('/jobs', jobsRouter);

export default router;
