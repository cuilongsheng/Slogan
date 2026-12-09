import '../src/infrastructure/observability/instrument-operations.js';
import { timingSafeEqual } from 'node:crypto';
import { QueueClient } from '@vercel/queue';
import pg from 'pg';
import type { IncomingMessage, ServerResponse } from 'node:http';

function authorized(request: IncomingMessage) {
  const secret = process.env.CRON_SECRET;
  if (!secret || process.env.VERCEL_ENV !== 'production') return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.authorization ?? '');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function expectedGeneration(request: IncomingMessage) {
  let body = '';
  for await (const chunk of request) body += chunk;
  const value = JSON.parse(body).expectedGeneration;
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('INVALID_GENERATION');
  return value;
}

async function current(pool: pg.Pool) {
  const result = await pool.query(
    'SELECT generation FROM "ManagedWorkerOwner" WHERE key=\'background\'',
  );
  return result.rows[0]?.generation ?? 0;
}

export default async function workerOwnerActivate(
  request: IncomingMessage,
  response: ServerResponse,
) {
  if (!authorized(request)) return response.writeHead(401).end();
  if (!['GET', 'POST'].includes(request.method ?? '')) return response.writeHead(405).end();
  const deploymentId = process.env.VERCEL_DEPLOYMENT_ID;
  if (!/^dpl_[A-Za-z0-9]+$/.test(deploymentId ?? '') || !process.env.DATABASE_URL)
    return response.writeHead(503).end();
  const ownerDeploymentId = deploymentId as string;
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    if (request.method === 'GET') {
      return response
        .writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify({ generation: await current(pool) }));
    }
    const expected = await expectedGeneration(request);
    const result = await pool.query(
      `INSERT INTO "ManagedWorkerOwner" (key,"deploymentId",generation)
       SELECT 'background',$1,$2::int+1
       WHERE $2::int=0 OR EXISTS (SELECT 1 FROM "ManagedWorkerOwner" WHERE key='background' AND generation=$2::int)
       ON CONFLICT (key) DO UPDATE SET "deploymentId"=$1,generation="ManagedWorkerOwner".generation+1,"activatedAt"=now()
       WHERE "ManagedWorkerOwner".generation=$2
       RETURNING "deploymentId",generation`,
      [ownerDeploymentId, expected],
    );
    const owner = result.rows[0];
    if (!owner) return response.writeHead(409).end();
    await new QueueClient({ deploymentId: ownerDeploymentId }).send(
      'slogan-maintenance',
      { kind: 'fallback', owner },
      { idempotencyKey: `g${owner.generation}-activation`, retentionSeconds: 604800 },
    );
    return response
      .writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ owner, activated: true }));
  } catch {
    return response.writeHead(503).end();
  } finally {
    await pool.end();
  }
}
