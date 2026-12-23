import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';
import { env } from '../config/env.js';

const { Pool } = pg;

export function createDb(connectionString: string = env.DATABASE_URL) {
  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });
  return { pool, db };
}

export type Database = ReturnType<typeof createDb>['db'];

const defaultConnection = createDb(env.DATABASE_URL);
export const pool = defaultConnection.pool;
export const db = defaultConnection.db;
