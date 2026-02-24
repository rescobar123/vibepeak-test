import * as dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    name: process.env.DB_NAME || 'vibepeak',
    user: process.env.DB_USER || 'vibepeak',
    password: process.env.DB_PASSWORD || 'vibepeak',
  },

  /** Límites de trabajos simultáneos por plan */
  concurrencyByPlan: {
    basic: 1,
    pro: 5,
  } as Record<string, number>,
} as const;
