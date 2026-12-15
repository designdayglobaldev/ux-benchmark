import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { generalLimiter, aiRateLimiter } from './middleware/rate-limiter';
import http from 'http';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createRedisClient, redis } from './lib/redis';
import Anthropic from '@anthropic-ai/sdk';
import { prisma, pool } from './db/prisma';
import categoryRoutes from './routes/category.routes';
import subcategoryRoutes from './routes/subcategory.routes';
import appRoutes from './routes/app.routes';
import flowRoutes from './routes/flow.routes';
import uiElementRoutes from './routes/uiElement.routes';
import patternRoutes from './routes/pattern.routes';
import screenRoutes from './routes/screen.routes';
import analyticsRoutes from './routes/analytics.routes';
import aiRoutes from './routes/ai.routes';
import aiRagRoutes from './routes/ai-rag.routes';
import searchRoutes from './routes/search.routes';
import authRoutes from './routes/auth.routes';
import exportRoutes from './routes/export.routes';
import appRequestRoutes from './routes/app-request.routes';
import configRoutes from './routes/config.routes';
import usersRoutes from './routes/users.routes';
import quotaRoutes from './routes/quota.routes';
import workspaceRoutes from './routes/workspace.routes';
import boardRoutes from './routes/board.routes';
import mobbinRoutes from './routes/mobbin.routes';
import featureFlagRoutes from './routes/feature-flag.routes';
import queueRoutes from './routes/queue.routes';
import { billingRouter, fulfilCharge } from './routes/billing.routes';
import { adminBillingRouter } from './routes/admin-billing.routes';
import onboardingRoutes from './routes/onboarding.routes';
import adminOnboardingRoutes from './routes/admin-onboarding.routes';
import { authenticateUser, verifySupabaseToken } from './middleware/auth.middleware';
import crypto from 'crypto';
import benchmarkRoutes from './routes/benchmark.routes';
const app = express();

// Trust reverse proxy (Nginx / Cloudflare) so Express and express-rate-limit correctly identify client IPs
app.set('trust proxy', 1);

// Security Headers & Restricted CORS
app.use(helmet({
  crossOriginResourcePolicy: false, // Allow cross-origin asset loading for images/canvas
}));

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:3000',
  'http://localhost:4173',
  'https://zibo.design',
  'https://www.zibo.design',
  'https://app.zibo.design',
  'https://admin.zibo.design',
  'https://ops-2026v4.zibo.design',
  'https://dev.zibo.design',
  'https://dev.admin.zibo.design',
];

const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
    : DEFAULT_ALLOWED_ORIGINS)
);

const corsOriginValidator = (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
  // Allow server-to-server / curl / same-origin requests with no Origin header
  if (!origin) return callback(null, true);
  if (allowedOrigins.has(origin) || (process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) {
    return callback(null, true);
  }
  return callback(new Error(`Origin ${origin} not allowed by CORS`));
};

app.use(cors({ origin: corsOriginValidator, credentials: true }));

// Webhook Route: Mounted BEFORE express.json() with raw body buffer (Page 14 of Implementation Plan)
// Preserves byte-exact payload for HMAC-SHA256 signature verification
app.post(
  '/api/v1/billing/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    try {
      const signature = req.headers['x-razorpay-signature'] as string;
      const eventId = req.headers['x-razorpay-event-id'] as string;

      if (!signature) {
        return res.status(400).json({ error: 'MISSING_SIGNATURE' });
      }

      const secret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
      if (!secret) {
        console.error('[Razorpay Webhook] Missing RAZORPAY_WEBHOOK_SECRET or RAZORPAY_KEY_SECRET environment variable.');
        return res.status(500).json({ error: 'SERVER_MISCONFIGURED' });
      }
      const rawBody = req.body;
      const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

      const expectedBuf = Buffer.from(expected, 'utf8');
      const signatureBuf = Buffer.from(signature, 'utf8');
      const isValid =
        expectedBuf.length === signatureBuf.length &&
        crypto.timingSafeEqual(expectedBuf, signatureBuf);

      if (!isValid) {
        console.warn('[Razorpay Webhook] Invalid signature rejected');
        return res.status(400).json({ error: 'INVALID_SIGNATURE' });
      }

      const payload = JSON.parse(rawBody.toString('utf8'));
      const event = payload.event;

      // 1. Mandatory Replay Guard: fall back to deterministic body hash if header is omitted
      const effectiveEventId =
        eventId || `sha256:${crypto.createHash('sha256').update(rawBody).digest('hex')}`;
      try {
        await prisma.paymentWebhookEvent.create({
          data: {
            eventId: effectiveEventId,
            event,
            entityId: payload.payload?.payment?.entity?.id || payload.payload?.subscription?.entity?.id,
            payload,
          },
        });
      } catch {
        // Unique violation means event was already processed (Race R6)
        console.log(`[Razorpay Webhook] Replay event ${effectiveEventId} safely acknowledged.`);
        return res.status(200).json({ status: 'ALREADY_PROCESSED' });
      }

      // 2. Dispatch to event handler (Pages 15-16 of Implementation Plan)
      if (
        event === 'subscription.charged' ||
        event === 'subscription.activated' ||
        event === 'payment.captured' ||
        event === 'order.paid'
      ) {
        const payment = payload.payload?.payment?.entity;
        const subscription = payload.payload?.subscription?.entity;
        const subId = subscription?.id || payment?.subscription_id || payment?.notes?.subscriptionId;
        let userId = subscription?.notes?.userId || payment?.notes?.userId;

        // Fallback: If notes.userId was not attached, find user by subscription ID in database
        if (!userId && subId) {
          const subRecord = await prisma.userSubscription.findUnique({
            where: { razorpaySubId: subId },
            select: { userId: true },
          });
          if (subRecord) {
            userId = subRecord.userId;
          }
        }

        if (userId && payment?.id && subId) {
          await fulfilCharge({
            userId,
            paymentId: payment.id,
            subId,
            amountMinor: payment.amount,
            currency: payment.currency,
            paymentMethod: payment.method,
            rawPayload: payload,
          });
        }
      }

      return res.status(200).json({ status: 'OK' });
    } catch (err: any) {
      console.error('[Razorpay Webhook Error]:', err);
      return res.status(500).json({ error: 'WEBHOOK_PROCESSING_FAILED' });
    }
  }
);

app.use(generalLimiter);
// Larger JSON payload limit only for image/upload routes; tight 2mb default elsewhere
const largeJsonParser = express.json({ limit: '25mb' });
app.use('/api/v1/ai', largeJsonParser);
app.use('/api/v1/benchmark', largeJsonParser);
app.use('/api/v1/screens', largeJsonParser);
app.use('/api/v1/export', largeJsonParser);
app.use('/api/v1/queues', largeJsonParser);
app.use(express.json({ limit: '2mb' }));
app.use(authenticateUser);

app.get('/', (_req, res) => {
  res.json({ message: 'Hello from the UX Library API!' });
});

// Liveness & readiness probes (required for PM2, load balancers, and Docker healthchecks)
app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get('/ready', async (_req, res) => {
  const checks: Record<string, 'ok' | 'degraded' | 'down'> = {
    postgres: 'down',
    redis: 'degraded',
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.postgres = 'ok';
  } catch (err) {
    console.error('[Readiness] Postgres check failed:', err);
  }

  try {
    if (redis && redis.status === 'ready') {
      await redis.ping();
      checks.redis = 'ok';
    }
  } catch {
    checks.redis = 'degraded';
  }

  const healthy = checks.postgres === 'ok';
  return res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ready' : 'not_ready',
    checks,
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/v1/categories', categoryRoutes);
app.use('/api/v1/subcategories', subcategoryRoutes);
app.use('/api/v1/apps', appRoutes);
app.use('/api/v1/flows', flowRoutes);
app.use('/api/v1/ui-elements', uiElementRoutes);
app.use('/api/v1/patterns', patternRoutes);
app.use('/api/v1/screens', screenRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/ai', aiRateLimiter, aiRoutes);
app.use('/api/v1/ai', aiRateLimiter, aiRagRoutes);
app.use('/api/v1/search', searchRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/export', exportRoutes);
app.use('/api/v1/app-requests', appRequestRoutes);
app.use('/api/v1/config', configRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/quota', quotaRoutes);
app.use('/api/v1/workspaces', workspaceRoutes);
app.use('/api/v1/boards', boardRoutes);
app.use('/api/v1/mobbin', mobbinRoutes);
app.use('/api/v1/feature-flags', featureFlagRoutes);
app.use('/api/v1/queues', queueRoutes);
app.use('/api/v1/billing', billingRouter);
app.use('/api/v1/admin', adminBillingRouter);
app.use('/api/v1/onboarding', onboardingRoutes);
app.use('/api/v1/admin/onboarding', adminOnboardingRoutes);
app.use('/api/v1/benchmark', benchmarkRoutes);

// Global Express error handler (catches CORS rejections, malformed JSON, and forwarded errors)
app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    return next(err);
  }
  const status = typeof err?.status === 'number' ? err.status : (err?.message?.includes('CORS') ? 403 : 500);
  if (status >= 500) {
    console.error('[Express Global Error]:', err);
  }
  return res.status(status).json({
    error: status === 403 ? 'CORS_FORBIDDEN' : 'INTERNAL_ERROR',
    message: process.env.NODE_ENV === 'production' && status >= 500
      ? 'Internal server error'
      : (err?.message || 'Internal server error'),
  });
});

const PORT = process.env.PORT || 4000;

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: corsOriginValidator,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  }
});

// Configure horizontal scaling adapter via Redis Pub/Sub (isolated per environment)
try {
  const pubClient = createRedisClient();
  const subClient = pubClient.duplicate();
  const socketIoRedisKey =
    process.env.SOCKET_IO_REDIS_KEY ||
    (process.env.NODE_ENV === 'production' ? 'socket.io:prod' : 'socket.io:staging');
  io.adapter(createAdapter(pubClient, subClient, { key: socketIoRedisKey }));
  console.log(`[Socket.IO] Redis adapter enabled (channel prefix: ${socketIoRedisKey}).`);
} catch (err: any) {
  console.warn('[Socket.IO] Redis adapter fallback, using in-memory adapter:', err.message);
}

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

async function canSocketAccessBoard(boardId: string, userId: string): Promise<boolean> {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: {
      workspaceId: true,
      workspace: { select: { ownerId: true } },
    },
  });
  if (!board) return false;
  if (board.workspace?.ownerId === userId) return true;
  const member = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId: board.workspaceId, userId } },
    select: { id: true },
  });
  return Boolean(member);
}

io.use(async (socket, next) => {
  try {
    const rawToken =
      (socket.handshake.auth?.token as string | undefined) ||
      (typeof socket.handshake.headers?.authorization === 'string' &&
      socket.handshake.headers.authorization.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.slice(7).trim()
        : undefined);

    if (!rawToken) {
      return next(new Error('UNAUTHORIZED'));
    }

    const user = await verifySupabaseToken(rawToken);
    if (!user) {
      return next(new Error('UNAUTHORIZED'));
    }

    socket.data.user = user;
    return next();
  } catch {
    return next(new Error('UNAUTHORIZED'));
  }
});

io.on('connection', (socket) => {
  const socketUserId = socket.data.user?.id as string | undefined;

  socket.on('join-board', async (boardId: string) => {
    if (!socketUserId || !boardId) return;
    try {
      if (!(await canSocketAccessBoard(boardId, socketUserId))) {
        socket.emit('error', { error: 'FORBIDDEN', message: 'Access denied to this board' });
        return;
      }
      socket.join(`board-${boardId}`);
    } catch (err) {
      console.error('[Socket.IO] join-board auth check error:', err);
    }
  });

  socket.on('chat-message', async (data: { boardId: string, message: any }) => {
    if (!socketUserId || !data?.boardId || !data?.message?.content) return;
    try {
      if (!(await canSocketAccessBoard(data.boardId, socketUserId))) {
        socket.emit('error', { error: 'FORBIDDEN', message: 'Access denied to this board' });
        return;
      }
      // 1. Fetch current board to get existing messages and screen context
      const board = await prisma.board.findUnique({ 
        where: { id: data.boardId },
        include: {
          screens: {
            include: {
              screen: {
                include: { app: true }
              }
            }
          }
        }
      });
      
      let currentMessages: any[] = [];
      if (board && board.canvasState) {
        currentMessages = board.canvasState as any[];
      }
      if (!Array.isArray(currentMessages)) currentMessages = [];
      
      // 2. Append user message
      currentMessages.push(data.message);
      
      await prisma.board.update({
        where: { id: data.boardId },
        data: { canvasState: currentMessages }
      });
      
      // Broadcast the user's message to everyone else
      socket.to(`board-${data.boardId}`).emit('chat-message', data.message);

      // If they mentioned the AI, trigger an AI response
      if (data.message.content.toLowerCase().includes('@ai')) {
        // Broadcast typing indicator
        io.to(`board-${data.boardId}`).emit('ai-typing', true);
        
        let screenContext = "The board has no screens saved yet.";
        if (board && board.screens && board.screens.length > 0) {
          const screenNames = board.screens.map((s: any) => `"${s.screen?.name || 'Screen'}" from the app ${s.screen?.app?.name || 'Unknown'}`).join(', ');
          screenContext = `The user has saved the following UI screens to this board for inspiration: ${screenNames}. Use this context if they ask questions about the board's designs.`;
        }

        try {
          const response = await anthropic.messages.create({
            model: 'claude-sonnet-5',
            max_tokens: 1024,
            system: `You are Zibo AI, a helpful, witty, and concise AI assistant built into the Zibo design platform workspace. You help teams collaborate and answer questions.\n\nContext about the current workspace: ${screenContext}`,
            messages: [
              { role: 'user', content: data.message.content }
            ]
          });

          const aiText = response.content
            .filter((block) => block.type === 'text')
            .map((block: any) => block.text)
            .join('\n') || "Sorry, I couldn't generate a response.";

          const aiMessage = {
            id: Date.now().toString(),
            content: aiText,
            user: { email: "Zibo AI" },
            createdAt: new Date().toISOString()
          };
          
          // Append AI message and save
          currentMessages.push(aiMessage);
          await prisma.board.update({
            where: { id: data.boardId },
            data: { canvasState: currentMessages }
          });

          // Broadcast AI response to everyone in the room (including sender)
          io.to(`board-${data.boardId}`).emit('chat-message', aiMessage);
        } catch (aiErr: any) {
          console.error("Anthropic AI chat error:", aiErr);
          const fallbackMsg = {
            id: Date.now().toString(),
            content: `I encountered an issue generating a response: ${aiErr?.message || 'Please check API quota or try again.'}`,
            user: { email: "Zibo AI" },
            createdAt: new Date().toISOString()
          };
          io.to(`board-${data.boardId}`).emit('chat-message', fallbackMsg);
        }
      }
    } catch (error) {
      console.error("DB/AI Error:", error);
    }
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  if (typeof process.send === 'function') {
    process.send('ready');
  }
});

let isShuttingDown = false;
async function gracefulShutdown(signal: string) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[Shutdown] Received ${signal}. Draining connections...`);

  const forceExitTimer = setTimeout(() => {
    console.error('[Shutdown] Forced exit after timeout.');
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  try {
    await new Promise<void>((resolve) => io.close(() => resolve()));
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.$disconnect();
    await pool.end();
    if (redis) {
      await redis.quit().catch(() => {});
    }
    console.log('[Shutdown] Clean shutdown complete.');
    process.exit(0);
  } catch (err) {
    console.error('[Shutdown] Error during shutdown:', err);
    process.exit(1);
  }
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  console.error('[Process] Unhandled Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught Exception:', err);
  gracefulShutdown('uncaughtException');
});
