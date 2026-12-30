"use strict";
/**
 * Main Server Entry Point
 * PDF Processing & Question Database API Server
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const compression_1 = __importDefault(require("compression"));
const morgan_1 = __importDefault(require("morgan"));
const dotenv_1 = __importDefault(require("dotenv"));
const fs_1 = __importDefault(require("fs"));
// Load environment variables
dotenv_1.default.config();
// Import routes
const upload_1 = __importDefault(require("./routes/upload"));
const questions_1 = __importDefault(require("./routes/questions"));
const tests_1 = __importDefault(require("./routes/tests"));
const stats_1 = __importDefault(require("./routes/stats"));
const processing_1 = __importDefault(require("./routes/processing"));
const papers_1 = __importDefault(require("./routes/papers"));
const testseries_1 = __importDefault(require("./routes/testseries"));
const answer_generation_1 = __importDefault(require("./routes/answer-generation"));
const reports_1 = __importDefault(require("./routes/reports"));
const payment_1 = __importStar(require("./routes/payment"));
const auth_1 = require("./middleware/auth");
const ai_tests_1 = __importDefault(require("./routes/ai-tests"));
const ai_chat_1 = __importDefault(require("./routes/ai-chat"));
const analytics_1 = __importDefault(require("./routes/analytics"));
const referrals_1 = __importDefault(require("./routes/referrals"));
const guest_session_1 = __importDefault(require("./routes/guest-session"));
const growth_1 = __importDefault(require("./routes/growth"));
const notes_1 = __importDefault(require("./routes/notes"));
const books_1 = __importStar(require("./routes/books"));
const app_config_1 = require("./routes/app-config");
const notifications_1 = require("./routes/notifications");
const account_1 = require("./routes/account");
const validate_env_1 = require("./config/validate-env");
// Initialize Express app
const app = (0, express_1.default)();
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
    if (!fs_1.default.existsSync(dir)) {
        fs_1.default.mkdirSync(dir, { recursive: true });
    }
});
// Middleware
app.use((0, helmet_1.default)({
    crossOriginResourcePolicy: false,
    crossOriginEmbedderPolicy: false,
}));
// Robust CORS Middleware - Reflects requesting origin & handles OPTIONS preflight
app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
    }
    else {
        res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, PATCH');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin, Range, x-guest-session, x-admin-secret, X-API-Key');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, X-Content-Range, ETag');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
    }
    next();
});
app.use((0, cors_1.default)({
    origin: true,
    credentials: true,
}));
app.use((0, compression_1.default)());
app.use(express_1.default.json({
    limit: '10mb',
    verify: (req, _res, buf) => {
        req.rawBody = buf.toString();
    },
}));
app.use(express_1.default.urlencoded({ extended: true, limit: '10mb' }));
app.use((0, morgan_1.default)(process.env.LOG_LEVEL || 'dev'));
// Lightweight per-IP rate limiter for sensitive endpoints
function createRateLimiter(maxRequests, windowMs) {
    const hits = new Map();
    return (req, res, next) => {
        if (req.path === "/webhook")
            return next();
        const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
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
app.use('/api/upload', upload_1.default);
app.use('/api/questions', questions_1.default);
app.use('/api/tests', tests_1.default);
app.use('/api/stats', stats_1.default);
app.use('/api/processing', processing_1.default);
app.use('/api/papers', papers_1.default);
app.use('/api/testseries', testseries_1.default);
app.use('/api/answers', answer_generation_1.default);
app.use('/api/reports', reportLimiter, reports_1.default);
app.use('/api/payment', paymentLimiter, payment_1.default);
app.post('/api/create-order', paymentLimiter, auth_1.optionalAuth, payment_1.razorpayCreateOrderHandler);
app.post('/api/verify-payment', paymentLimiter, auth_1.optionalAuth, payment_1.razorpayVerifyPaymentHandler);
app.use('/api/ai-tests', aiLimiter, ai_tests_1.default);
app.use('/api/ai-chat', aiLimiter, ai_chat_1.default);
app.use('/api/ai', aiLimiter, ai_chat_1.default);
app.use('/api/analytics', analyticsLimiter, analytics_1.default);
app.use('/api/referrals', referralLimiter, referrals_1.default);
app.use('/api/guest', guestLimiter, guest_session_1.default);
app.use('/api/growth', growth_1.default);
app.use('/api/notes', notes_1.default);
app.use('/api/books', books_1.default);
app.use('/api/app', app_config_1.publicAppRouter);
app.use('/api/admin/cms', app_config_1.adminCmsRouter);
app.use('/api/notifications', notifications_1.notificationsRouter);
app.use('/api/admin/notifications', notifications_1.adminNotificationsRouter);
app.use('/api/account', account_1.accountRouter);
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
app.use((err, req, res, next) => {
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
    const envCheck = (0, validate_env_1.validateProductionConfig)();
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
        (0, books_1.runBookPreorderReconciliationJob)().catch((err) => console.warn('[BookPreorder] Scheduled reconcile error:', err?.message || err));
    }, 15 * 60 * 1000);
    bookReconTimer.unref();
}
exports.default = app;
//# sourceMappingURL=index.js.map