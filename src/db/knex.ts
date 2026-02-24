import path from 'path';
import knex from 'knex';
import * as dotenv from 'dotenv';

dotenv.config();

const env = process.env.NODE_ENV || 'development';

const db = knex({
  client: 'postgresql',
  connection: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'vibepeak',
    user: process.env.DB_USER || 'vibepeak',
    password: process.env.DB_PASSWORD || 'vibepeak',
  },
  pool: { min: 1, max: env === 'production' ? 10 : 5 },
  migrations: {
    directory: path.join(__dirname, 'migrations'),
  },
  seeds: {
    directory: path.join(__dirname, 'seeds'),
  },
});

export default db;
