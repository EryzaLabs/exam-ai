/**
 * Main Server Entry Point
 * PDF Processing & Question Database API Server
 */

import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Load environment variables
dotenv.config();

// Import routes
import uploadRoutes from './routes/upload';
import questionRoutes from './routes/questions';
import testRoutes from './routes/tests';
import statsRoutes from './routes/stats';
import processingRoutes from './routes/processing';
import paperRoutes from './routes/papers';
import testseriesRoutes from './routes/testseries';
import answerGenerationRoutes from './routes/answer-generation';
import reportsRoutes from './routes/reports';
import paymentRoutes, {
  razorpayCreateOrderHandler,
  razorpayVerifyPaymentHandler,
} from './routes/payment';
import { optionalAuth } from './middleware/auth';
import aiTestRoutes from './routes/ai-tests';
import aiChatRoutes from './routes/ai-chat';
import analyticsRoutes from './routes/analytics';
import referralRoutes from './routes/referrals';
import guestSessionRoutes from './routes/guest-session';
import growthRoutes from './routes/growth';
import notesRoutes from './routes/notes';
import booksRoutes, { runBookPreorderReconciliationJob } from './routes/books';
import { publicAppRouter, adminCmsRouter } from './routes/app-config';
import { notificationsRouter, adminNotificationsRouter } from './routes/notifications';
import { accountRouter } from './routes/account';
import { validateProductionConfig } from './config/validate-env';

// Initialize Express app
const app: Express = express();
const PORT = process.env.PORT || 5670;

// Ensure required directories exist
const dirs = [
  process.env.UPLOAD_DIR || './uploads',
  process.env.OUTPUT_DIR || './output',
  process.env.CACHE_DIR || './cache',
  process.env.TEMP_DIR || './temp',
  './data',
  './logs',
];

dirs.forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Middleware
app.use(helmet({
  crossOriginResourcePolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// Robust CORS Middleware - Reflects requesting origin & handles OPTIONS preflight
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, PATCH');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Requested-With, Accept, Origin, Range, x-guest-session, x-admin-secret, X-API-Key'
  );
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, X-Content-Range, ETag');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(compression());
app.use(
  express.json({
    limit: '10mb',
    verify: (req: any, _res, buf) => {
      req.rawBody = buf.toString();
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan(process.env.LOG_LEVEL || 'dev'));

// Lightweight per-IP rate limiter for sensitive endpoints
function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path === "/webhook") return next();
    const ip =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
      req.ip ||
      "unknown";
    const now = Date.now();
    const entry = hits.get(ip);
    if (!entry || now > entry.resetAt) {
      hits.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count++;
    if (entry.count > maxRequests) {
      return res.status(429).json({
        error: "Too many requests. Please slow down and try again shortly.",
      });
    }
    next();
  };
}

const paymentLimiter = createRateLimiter(30, 60 * 1000);
const aiLimiter = createRateLimiter(25, 60 * 1000);
const reportLimiter = createRateLimiter(20, 60 * 1000);
const analyticsLimiter = createRateLimiter(120, 60 * 1000);
const referralLimiter = createRateLimiter(30, 60 * 1000);
const guestLimiter = createRateLimiter(60, 60 * 1000);

// API Routes
app.use('/api/upload', uploadRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/tests', testRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/processing', processingRoutes);
app.use('/api/papers', paperRoutes);
app.use('/api/testseries', testseriesRoutes);
app.use('/api/answers', answerGenerationRoutes);
app.use('/api/reports', reportLimiter, reportsRoutes);
app.use('/api/payment', paymentLimiter, paymentRoutes);
app.post('/api/create-order', paymentLimiter, optionalAuth, razorpayCreateOrderHandler);
app.post('/api/verify-payment', paymentLimiter, optionalAuth, razorpayVerifyPaymentHandler);
app.use('/api/ai-tests', aiLimiter, aiTestRoutes);
app.use('/api/ai-chat', aiLimiter, aiChatRoutes);
app.use('/api/ai', aiLimiter, aiChatRoutes);
app.use('/api/analytics', analyticsLimiter, analyticsRoutes);
app.use('/api/referrals', referralLimiter, referralRoutes);
app.use('/api/guest', guestLimiter, guestSessionRoutes);
app.use('/api/growth', growthRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/books', booksRoutes);
app.use('/api/app', publicAppRouter);
app.use('/api/admin/cms', adminCmsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/admin/notifications', adminNotificationsRouter);
app.use('/api/account', accountRouter);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'Exam AI - PDF Processing Server',
    version: '1.0.0',
    endpoints: {
      health: '/health',
      upload: '/api/upload',
      questions: '/api/questions',
      tests: '/api/tests',
      stats: '/api/stats',
      processing: '/api/processing',
    },
  });
});

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);
  
  res.status(err.status || 500).json({
    error: {
      message: err.message || 'Internal server error',
      status: err.status || 500,
    },
  });
});

// Start server
if (require.main === module) {
  const envCheck = validateProductionConfig();
  if (!envCheck.valid) {
    console.error('❌ FATAL: Production configuration validation failed:');
    envCheck.errors.forEach((e) => console.error(`   - ${e}`));
    process.exit(1);
  }
  app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📝 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔑 VLM Provider: ${process.env.VLM_PROVIDER || 'qwen'}`);
  console.log(`📁 Upload directory: ${process.env.UPLOAD_DIR || './uploads'}`);
  console.log(`💾 Database: ${process.env.DB_PATH || './data/questions.db'}`);
  console.log(`\n✅ Server ready to process PDFs!\n`);
  });
}

if (require.main === module) {
  const bookReconTimer = setInterval(() => {
    runBookPreorderReconciliationJob().catch((err) =>
      console.warn('[BookPreorder] Scheduled reconcile error:', err?.message || err)
    );
  }, 15 * 60 * 1000);
  bookReconTimer.unref();
}

export default app;
