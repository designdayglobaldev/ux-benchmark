import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import path from 'path';

// Explicitly load apps/api/.env so pool always has the correct credentials
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config();

// Prefer pooled DATABASE_URL for runtime API queries; fall back to DIRECT_URL if unset
const connectionString = process.env.DATABASE_URL || process.env.DIRECT_URL;

export const pool = new Pool({
  connectionString,
  max: Number(process.env.DB_POOL_MAX || 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  ssl: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true'
    ? true
    : { rejectUnauthorized: false },
});
const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({ adapter });
