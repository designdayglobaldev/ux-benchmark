import 'dotenv/config';
import { prisma, pool } from './db/prisma';
import { redis } from './lib/redis';
import {
  exportWorker,
  screenAnalysisWorker,
  billingCronWorker,
  initBillingSchedulers,
} from './queues/workers';

async function startWorker() {
  console.log('[Worker] Starting dedicated BullMQ worker process...');
  await initBillingSchedulers();
  console.log('[Worker] Ready: exportWorker, screenAnalysisWorker, billingCronWorker active.');

  if (typeof process.send === 'function') {
    process.send('ready');
  }
}

startWorker().catch((err) => {
  console.error('[Worker] Fatal startup error:', err);
  process.exit(1);
});

let isShuttingDown = false;
async function gracefulShutdown(signal: string) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[Worker] Received ${signal}. Closing BullMQ workers...`);

  const forceExitTimer = setTimeout(() => {
    console.error('[Worker] Forced exit after shutdown timeout.');
    process.exit(1);
  }, 15_000);
  forceExitTimer.unref();

  try {
    await Promise.allSettled([
      exportWorker.close(),
      screenAnalysisWorker.close(),
      billingCronWorker.close(),
    ]);
    await prisma.$disconnect();
    await pool.end();
    if (redis) {
      await redis.quit().catch(() => {});
    }
    console.log('[Worker] Clean shutdown complete.');
    process.exit(0);
  } catch (err) {
    console.error('[Worker] Error during shutdown:', err);
    process.exit(1);
  }
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  console.error('[Worker] Unhandled Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[Worker] Uncaught Exception:', err);
  gracefulShutdown('uncaughtException');
});
