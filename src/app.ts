import express, { type Application as ExpressApplication } from 'express';
import routes from './routes';
import { errorHandler } from './middleware';

const app: ExpressApplication = express();

app.use(express.json());
app.use(routes);
app.use(errorHandler);

export default app;
