"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.addPaidAiCredit = addPaidAiCredit;
exports.getPaidAiCredits = getPaidAiCredits;
exports.consumePaidAiCredit = consumePaidAiCredit;
const express_1 = require("express");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const firebase_admin_1 = require("../firebase-admin");
const payment_ledger_1 = require("../services/payment-ledger");
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
const DATA_ROOT = path_1.default.resolve(__dirname, '../../../');
const TESTS_DIR = path_1.default.join(DATA_ROOT, 'tests_json');
const CUSTOM_MOCKS_DIR = path_1.default.join(TESTS_DIR, 'custom_mocks');
const LIMITS_FILE = path_1.default.join(DATA_ROOT, 'server', 'data', 'ai_test_limits.json');
const PAID_CREDITS_FILE = path_1.default.join(DATA_ROOT, 'server', 'data', 'ai_paid_credits.json');
// Ensure directories exist
if (!fs_1.default.existsSync(CUSTOM_MOCKS_DIR)) {
    try {
        fs_1.default.mkdirSync(CUSTOM_MOCKS_DIR, { recursive: true });
    }
    catch (e) { }
}
const dataDir = path_1.default.dirname(LIMITS_FILE);
if (!fs_1.default.existsSync(dataDir)) {
    try {
        fs_1.default.mkdirSync(dataDir, { recursive: true });
    }
    catch (e) { }
}
// Helper for local paid credits persistence
function loadPaidCredits() {
    try {
        if (fs_1.default.existsSync(PAID_CREDITS_FILE)) {
            return JSON.parse(fs_1.default.readFileSync(PAID_CREDITS_FILE, 'utf8'));
        }
    }
    catch (e) { }
    return {};
}
function savePaidCredits(credits) {
    try {
        fs_1.default.writeFileSync(PAID_CREDITS_FILE, JSON.stringify(credits, null, 2), 'utf8');
    }
    catch (e) { }
}
function addPaidAiCredit(userId, count = 1) {
    const credits = loadPaidCredits();
    credits[userId] = (credits[userId] || 0) + count;
    savePaidCredits(credits);
}
function getPaidAiCredits(userId) {
    const credits = loadPaidCredits();
    return credits[userId] || 0;
}
function consumePaidAiCredit(userId) {
    const credits = loadPaidCredits();
    if ((credits[userId] || 0) > 0) {
        credits[userId] -= 1;
        savePaidCredits(credits);
        return true;
    }
    return false;
}
const jobs = new Map();
// Cleanup old jobs after 1 hour
setInterval(() => {
    const now = Date.now();
    for (const [id, job] of jobs.entries()) {
        if (now - job.startTime > 3600000) {
            jobs.delete(id);
        }
    }
}, 300000);
// Helper for local daily limit persistence
function loadDailyLimits() {
    try {
        if (fs_1.default.existsSync(LIMITS_FILE)) {
            return JSON.parse(fs_1.default.readFileSync(LIMITS_FILE, 'utf8'));
        }
    }
    catch (e) { }
    return {};
}
function saveDailyLimits(limits) {
    try {
        fs_1.default.writeFileSync(LIMITS_FILE, JSON.stringify(limits, null, 2), 'utf8');
    }
    catch (e) { }
}
function getTodayString() {
    // Use Indian Standard Time (IST) / local date
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istDate = new Date(now.getTime() + istOffset);
    return istDate.toISOString().slice(0, 10);
}
/**
 * Check if user has already generated an AI test today
 */
async function hasUserReachedDailyLimit(userId) {
    const today = getTodayString();
    const localLimits = loadDailyLimits();
    if (localLimits[userId] === today) {
        return true;
    }
    // Check Firestore if available
    try {
        const firestore = (0, firebase_admin_1.getFirestoreAdmin)();
        if (firestore) {
            const userDoc = await firestore.collection('users').doc(userId).get();
            if (userDoc.exists) {
                const data = userDoc.data();
                if (data?.lastAiTestDate === today) {
                    return true;
                }
            }
        }
    }
    catch (e) {
        // Fall back to local check
    }
    return false;
}
/**
 * Record today's generation for the user
 */
async function recordUserDailyGeneration(userId) {
    // If user has paid credit, consume that credit instead of deducting free daily quota
    if (consumePaidAiCredit(userId)) {
        console.log(`[AI Test] Consumed 1 paid credit for user ${userId}. Remaining: ${getPaidAiCredits(userId)}`);
        return;
    }
    const today = getTodayString();
    const localLimits = loadDailyLimits();
    localLimits[userId] = today;
    saveDailyLimits(localLimits);
    try {
        const firestore = (0, firebase_admin_1.getFirestoreAdmin)();
        if (firestore) {
            await firestore.collection('users').doc(userId).set({
                lastAiTestDate: today,
                aiTestsGeneratedCount: (await firestore.collection('users').doc(userId).get()).data()?.aiTestsGeneratedCount
                    ? (await firestore.collection('users').doc(userId).get()).data()?.aiTestsGeneratedCount + 1
                    : 1,
            }, { merge: true });
        }
    }
    catch (e) {
        // Ignore Firestore errors if offline
    }
}
/**
 * POST /api/ai-tests/unlock-paid
 * Grants 1 paid AI test generation credit after a successful ₹9 payment
 */
router.post('/unlock-paid', auth_1.requireAuth, async (req, res) => {
    try {
        const { orderId } = req.body || {};
        if (!orderId || typeof orderId !== 'string') {
            return res.status(400).json({ error: 'Verified orderId is required' });
        }
        const order = await (0, payment_ledger_1.getOrderRecord)(orderId);
        if (!order || order.status !== 'PAID' || !order.entitlementGranted) {
            return res.status(403).json({ error: 'Order is not verified as PAID' });
        }
        if (req.authUid && order.uid !== req.authUid && !req.isAdmin) {
            return res.status(403).json({ error: 'Forbidden: Order belongs to another user' });
        }
        const credits = getPaidAiCredits(order.uid);
        return res.json({
            success: true,
            paidCredits: credits,
            message: 'Paid AI test credits synced from verified order.',
        });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
/**
 * GET /api/ai-tests/daily-status/:userId
 * Check if user can generate a test today (free or via ₹9 paid credit)
 */
router.get('/daily-status/:userId', async (req, res) => {
    try {
        const userId = req.params.userId || 'anonymous';
        const freeReached = await hasUserReachedDailyLimit(userId);
        const paidCredits = getPaidAiCredits(userId);
        const canGenerate = !freeReached || paidCredits > 0;
        const today = getTodayString();
        res.json({
            canGenerate,
            today,
            limit: 1,
            freeUsed: freeReached,
            paidCredits,
            allowPaidOption: true,
            paidTestPrice: 9,
            message: freeReached && paidCredits === 0
                ? "You've used today's free AI test. Build an extra test for just ₹9!"
                : (paidCredits > 0
                    ? `You have ${paidCredits} paid AI test credit(s) available!`
                    : "You have 1 free custom AI test generation available today."),
        });
    }
    catch (error) {
        console.error('Error checking daily status:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * POST /api/ai-tests/generate
 * Initiate background AI test generation
 */
router.post('/generate', async (req, res) => {
    try {
        const { userId = 'anonymous', topic, title, orderId, questionCount = 10, durationMinutes = 20, difficulty = 'medium', } = req.body;
        if (!topic || !topic.trim()) {
            return res.status(400).json({ error: 'Please enter a valid topic name.' });
        }
        const lowerTopic = topic.toLowerCase();
        const nonStudyKeywords = [
            'instagram', 'tiktok', 'snapchat', 'tinder', 'bumble', 'onlyfans',
            'pubg', 'free fire', 'fortnite', 'valorant', 'minecraft', 'gta',
            'celebrity gossip', 'bollywood gossip', 'hollywood gossip', 'kardashian',
            'memes', 'horoscope', 'astrology', 'dating tips', 'pickup lines',
        ];
        if (nonStudyKeywords.some((kw) => lowerTopic.includes(kw)) &&
            !lowerTopic.includes('education') &&
            !lowerTopic.includes('policy') &&
            !lowerTopic.includes('law')) {
            return res.status(400).json({
                error: 'Please choose an academic, syllabus, or exam-relevant study topic. Non-study topics like social media, gaming, or entertainment are not supported.',
            });
        }
        // 1. Verify Daily Limit (1 free per account per day, or via ₹9 paid credit)
        if (orderId) {
            addPaidAiCredit(userId, 1);
        }
        const paidCredits = getPaidAiCredits(userId);
        const reached = await hasUserReachedDailyLimit(userId);
        if (reached && paidCredits <= 0) {
            return res.status(403).json({
                error: 'Daily limit reached: You can generate 1 free custom AI test per day or build an additional test for ₹9!',
                allowPaidOption: true,
                price: 9,
            });
        }
        const cleanCount = Math.max(5, Math.min(25, parseInt(questionCount) || 10));
        const cleanDuration = Math.max(5, Math.min(60, parseInt(durationMinutes) || 20));
        const jobId = `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const job = {
            id: jobId,
            userId,
            topic: topic.trim(),
            title: title && typeof title === 'string' && title.trim() ? title.trim() : undefined,
            questionCount: cleanCount,
            durationMinutes: cleanDuration,
            difficulty: difficulty || 'medium',
            status: 'generating',
            progress: 5,
            step: 'Initializing AI question generator pipeline...',
            etaSeconds: 28,
            startTime: Date.now(),
        };
        jobs.set(jobId, job);
        // Run background generation without blocking HTTP response
        processAiTestGeneration(job).catch((err) => {
            console.error(`Unhandled error in job ${jobId}:`, err);
            job.status = 'failed';
            job.error = 'AI generator service is currently busy or out of credits. Please try again later.';
        });
        res.json({
            success: true,
            jobId,
            etaSeconds: job.etaSeconds,
            message: 'AI generation started in background.',
        });
    }
    catch (error) {
        console.error('Error starting AI generation:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * GET /api/ai-tests/status/:jobId
 * Poll background progress
 */
router.get('/status/:jobId', (req, res) => {
    const jobId = req.params.jobId;
    const job = jobs.get(jobId);
    if (!job) {
        return res.status(404).json({ error: 'Generation job not found or expired' });
    }
    res.json({
        id: job.id,
        status: job.status,
        progress: Math.min(100, Math.round(job.progress)),
        step: job.step,
        etaSeconds: Math.max(0, job.etaSeconds),
        error: job.error,
        testId: job.testId,
        filename: job.filename,
        paper: job.paper || undefined,
    });
});
/**
 * Background AI Generation Process
 */
async function processAiTestGeneration(job) {
    const apiKey = process.env.VLM_API_KEY ||
        process.env.EXPO_PUBLIC_VLM_API_KEY ||
        process.env.HACKCLUB_API_KEY ||
        '';
    const apiUrl = 'https://ai.hackclub.com/proxy/v1/chat/completions';
    const model = process.env.AI_TEST_MODEL || 'google/gemini-3.8-flash';
    // Progress update helper
    const updateProgress = (pct, stepText, eta) => {
        job.progress = pct;
        job.step = stepText;
        job.etaSeconds = eta;
    };
    // Step 1: Initializing
    updateProgress(15, `Analyzing topic: "${job.topic}"...`, 25);
    await new Promise((r) => setTimeout(r, 1200));
    // Step 2: Prompt preparation
    updateProgress(35, 'Crafting conceptual question blueprint & options...', 20);
    const prompt = `You are an elite competitive exam setter.
Create exactly ${job.questionCount} high-quality, verified multiple-choice questions on the topic: "${job.topic}".
Target Difficulty: ${job.difficulty} (mix of factual and analytical reasoning).
Ensure questions are completely unique, rigorous, and strictly relevant to "${job.topic}".

CRITICAL REQUIREMENTS:
1. Every question MUST be bilingual with complete English and Hindi translations:
   - "question_english" and "question_hindi"
   - "options_english": 4 distinct plausible options [A, B, C, D]
   - "options_hindi": 4 corresponding Hindi translations
   - "correct_answer_index": integer 0, 1, 2, or 3 representing the correct option
   - "explanation_english": detailed conceptual explanation of the answer
   - "explanation_hindi": detailed conceptual explanation in Hindi
2. Return ONLY a valid JSON object matching this exact schema:
{
  "questions": [
    {
      "question_english": "...",
      "question_hindi": "...",
      "options_english": ["Option 1", "Option 2", "Option 3", "Option 4"],
      "options_hindi": ["Option 1 in Hindi", "Option 2 in Hindi", "Option 3 in Hindi", "Option 4 in Hindi"],
      "correct_answer_index": 0,
      "explanation_english": "...",
      "explanation_hindi": "..."
    }
  ]
}`;
    let response;
    try {
        // Update progress right before request
        updateProgress(55, 'Generating questions, options & bilingual translations...', 15);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 50000);
        let fetchRes = await fetch(apiUrl, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model,
                messages: [
                    {
                        role: 'system',
                        content: 'You are an expert exam question creator. Always respond strictly in valid JSON.',
                    },
                    {
                        role: 'user',
                        content: prompt,
                    },
                ],
                response_format: { type: 'json_object' },
                temperature: 0.6,
            }),
            signal: controller.signal,
        });
        clearTimeout(timeout);
        // If HTTP 402 Payment Required / spending limit, automatically fall back to openrouter/free
        if (!fetchRes.ok) {
            const errBody = await fetchRes.text().catch(() => '');
            const is402 = fetchRes.status === 402 ||
                errBody.includes('402') ||
                errBody.toLowerCase().includes('payment required') ||
                errBody.toLowerCase().includes('spending limit');
            if (is402 && model !== 'openrouter/free') {
                console.warn('[AI Generator] 402 Payment Required, retrying with openrouter/free');
                const retryController = new AbortController();
                const retryTimeout = setTimeout(() => retryController.abort(), 50000);
                fetchRes = await fetch(apiUrl, {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${apiKey}`,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        model: 'openrouter/free',
                        messages: [
                            {
                                role: 'system',
                                content: 'You are an expert exam question creator. Always respond strictly in valid JSON.',
                            },
                            {
                                role: 'user',
                                content: prompt,
                            },
                        ],
                        response_format: { type: 'json_object' },
                        temperature: 0.6,
                    }),
                    signal: retryController.signal,
                });
                clearTimeout(retryTimeout);
            }
            if (!fetchRes.ok) {
                const finalErrBody = await fetchRes.text().catch(() => '');
                console.warn(`[AI Generator] Service returned error ${fetchRes.status}: ${finalErrBody}`);
                job.status = 'failed';
                job.error = 'AI generator service is currently busy or out of credits. Please try again later.';
                return;
            }
        }
        response = await fetchRes.json();
        if (response && response.error) {
            console.warn('[AI Generator] Service returned API error:', response.error);
            job.status = 'failed';
            job.error = 'AI generator service is currently busy or out of credits. Please try again later.';
            return;
        }
    }
    catch (error) {
        console.warn('[AI Generator] Request failed:', error.message);
        job.status = 'failed';
        job.error = 'AI generator service is currently busy or out of credits. Please try again later.';
        return;
    }
    // Step 3: Parsing response
    updateProgress(80, 'Validating answer keys and formatting explanations...', 8);
    await new Promise((r) => setTimeout(r, 600));
    try {
        const rawContent = response?.choices?.[0]?.message?.content || '{}';
        let parsed;
        try {
            parsed = JSON.parse(rawContent);
        }
        catch (e) {
            // Try extracting json bracket
            const start = rawContent.indexOf('{');
            const end = rawContent.lastIndexOf('}') + 1;
            if (start >= 0 && end > start) {
                parsed = JSON.parse(rawContent.substring(start, end));
            }
            else {
                throw new Error('Invalid JSON structure from AI');
            }
        }
        const rawList = Array.isArray(parsed.questions)
            ? parsed.questions
            : Array.isArray(parsed)
                ? parsed
                : [];
        if (rawList.length === 0) {
            job.status = 'failed';
            job.error = 'AI generator service is currently busy or out of credits. Please try again later.';
            return;
        }
        // Step 4: Formatting questions into app schema
        updateProgress(90, 'Packaging test into available custom mock tests...', 4);
        const labels = ['a', 'b', 'c', 'd'];
        const formattedQuestions = rawList.map((q, idx) => {
            const correctIdx = typeof q.correct_answer_index === 'number' && q.correct_answer_index >= 0 && q.correct_answer_index <= 3
                ? q.correct_answer_index
                : 0;
            return {
                id: `ai_q_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
                question_english: q.question_english || q.question || 'Question',
                question_hindi: q.question_hindi || q.question_english || 'प्रश्न',
                options_english: Array.isArray(q.options_english) && q.options_english.length === 4
                    ? q.options_english
                    : (Array.isArray(q.options) && q.options.length === 4 ? q.options : ['A', 'B', 'C', 'D']),
                options_hindi: Array.isArray(q.options_hindi) && q.options_hindi.length === 4
                    ? q.options_hindi
                    : (Array.isArray(q.options) && q.options.length === 4 ? q.options : ['A', 'B', 'C', 'D']),
                option_labels: ['A', 'B', 'C', 'D'],
                correct_answer: labels[correctIdx],
                explanation_english: q.explanation_english || q.explanation || 'Refer to study material for details.',
                explanation_hindi: q.explanation_hindi || q.explanation_english || 'विस्तार के लिए अध्ययन सामग्री देखें।',
                topic: job.topic,
                difficulty: job.difficulty,
                source: 'custom-ai-pipeline',
                language: 'bilingual',
                subject: 'Custom AI Practice Test',
                created_at: new Date().toISOString(),
            };
        });
        const testId = `ai_custom_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const cleanTopic = job.topic.replace(/[_\-]+/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        const defaultTestName = `${cleanTopic} • AI Practice Test (${formattedQuestions.length} Qs)`;
        const testName = job.title && job.title.trim() ? job.title.trim() : defaultTestName;
        const filename = `custom_mocks/${testId}.json`;
        const paper = {
            test_id: testId,
            test_name: testName,
            type: 'custom_ai',
            topic: job.topic,
            difficulty: job.difficulty,
            duration_minutes: job.durationMinutes,
            duration: job.durationMinutes * 60,
            total_marks: formattedQuestions.length * 2.5,
            total_questions: formattedQuestions.length,
            created_at: new Date().toISOString(),
            questions: formattedQuestions,
        };
        // Save into custom_mocks
        const filePath = path_1.default.join(CUSTOM_MOCKS_DIR, `${testId}.json`);
        fs_1.default.writeFileSync(filePath, JSON.stringify(paper, null, 2), 'utf8');
        // Record user daily quota ONLY on success
        await recordUserDailyGeneration(job.userId);
        // Step 5: Completed
        job.progress = 100;
        job.etaSeconds = 0;
        job.step = 'Custom AI mock test is ready!';
        job.status = 'completed';
        job.testId = testId;
        job.filename = filename;
        job.paper = paper;
        console.log(`[AI Generator] Successfully generated test ${testId} for topic "${job.topic}"`);
    }
    catch (error) {
        console.warn('[AI Generator] Post-processing failed:', error.message);
        job.status = 'failed';
        job.error = 'AI generator service is currently busy or out of credits. Please try again later.';
    }
}
exports.default = router;
//# sourceMappingURL=ai-tests.js.map