"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordServerAnalyticsEvent = recordServerAnalyticsEvent;
const express_1 = require("express");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const auth_1 = require("../middleware/auth");
const payment_ledger_1 = require("../services/payment-ledger");
const router = (0, express_1.Router)();
const DATA_DIR = path_1.default.resolve(__dirname, '../../data');
const EVENTS_FILE = path_1.default.join(DATA_DIR, 'analytics_events.jsonl');
if (!fs_1.default.existsSync(DATA_DIR)) {
    fs_1.default.mkdirSync(DATA_DIR, { recursive: true });
}
const ALLOWED_EVENTS = new Set([
    'landing_page_view',
    'exam_page_view',
    'free_test_view',
    'free_test_started',
    'free_test_completed',
    'signup_started',
    'signup_completed',
    'checkout_started',
    'payment_success',
    'payment_failed',
    'pass_activated',
    'whatsapp_share_clicked',
]);
const SERVER_ONLY_EVENTS = new Set(['payment_success', 'pass_activated']);
function recordServerAnalyticsEvent(event) {
    try {
        const record = {
            ...event,
            timestamp: new Date().toISOString(),
        };
        fs_1.default.appendFileSync(EVENTS_FILE, JSON.stringify(record) + '\n', 'utf8');
    }
    catch (err) {
        console.error('[Analytics] Server event write error:', err);
    }
}
router.post('/event', (req, res) => {
    try {
        const body = req.body || {};
        const event = String(body.event || '').trim();
        const visitorId = String(body.visitorId || '').trim();
        if (!event || !ALLOWED_EVENTS.has(event) || !visitorId) {
            return res.status(400).json({ error: 'Valid event and visitorId are required' });
        }
        if (SERVER_ONLY_EVENTS.has(event)) {
            return res.status(403).json({
                error: 'Verified payment and pass activation events can only be emitted by the server',
            });
        }
        const record = {
            event,
            visitorId: visitorId.slice(0, 64),
            uid: body.uid ? String(body.uid).slice(0, 64) : undefined,
            exam_category: body.exam_category ? String(body.exam_category).slice(0, 32) : undefined,
            utm_source: body.utm_source ? String(body.utm_source).slice(0, 64) : undefined,
            utm_medium: body.utm_medium ? String(body.utm_medium).slice(0, 64) : undefined,
            utm_campaign: body.utm_campaign ? String(body.utm_campaign).slice(0, 96) : undefined,
            utm_content: body.utm_content ? String(body.utm_content).slice(0, 96) : undefined,
            landing_page: body.landing_page ? String(body.landing_page).slice(0, 128) : undefined,
            testId: body.testId ? String(body.testId).slice(0, 96) : undefined,
            planId: body.planId ? String(body.planId).slice(0, 32) : undefined,
            timestamp: new Date().toISOString(),
        };
        fs_1.default.appendFileSync(EVENTS_FILE, JSON.stringify(record) + '\n', 'utf8');
        return res.json({ success: true });
    }
    catch (err) {
        console.error('[Analytics] Event write error:', err);
        return res.status(500).json({ error: 'Failed to record analytics event' });
    }
});
router.get('/summary', auth_1.requireAdmin, (req, res) => {
    try {
        const days = Math.max(1, Math.min(365, parseInt(String(req.query.days || '30'), 10) || 30));
        const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
        let events = [];
        if (fs_1.default.existsSync(EVENTS_FILE)) {
            const lines = fs_1.default.readFileSync(EVENTS_FILE, 'utf8').split('\n').filter(Boolean);
            for (const line of lines) {
                try {
                    const ev = JSON.parse(line);
                    const ts = new Date(ev.timestamp).getTime();
                    if (!isNaN(ts) && ts >= cutoff) {
                        events.push(ev);
                    }
                }
                catch {
                    // Skip malformed line
                }
            }
        }
        const countByEvent = {};
        const uniqueVisitors = new Set();
        const examBreakdown = {};
        const sourceBreakdown = {};
        for (const ev of events) {
            countByEvent[ev.event] = (countByEvent[ev.event] || 0) + 1;
            uniqueVisitors.add(ev.visitorId);
            if (ev.exam_category) {
                const ex = ev.exam_category.toLowerCase();
                if (!examBreakdown[ex]) {
                    examBreakdown[ex] = { views: 0, starts: 0, completions: 0, paid: 0 };
                }
                if (ev.event === 'exam_page_view' || ev.event === 'landing_page_view')
                    examBreakdown[ex].views++;
                if (ev.event === 'free_test_started')
                    examBreakdown[ex].starts++;
                if (ev.event === 'free_test_completed')
                    examBreakdown[ex].completions++;
                if (ev.event === 'payment_success')
                    examBreakdown[ex].paid++;
            }
            const src = ev.utm_source || 'direct';
            if (!sourceBreakdown[src]) {
                sourceBreakdown[src] = { visitors: new Set(), starts: 0, paid: 0, revenue: 0 };
            }
            sourceBreakdown[src].visitors.add(ev.visitorId);
            if (ev.event === 'free_test_started')
                sourceBreakdown[src].starts++;
            if (ev.event === 'payment_success') {
                sourceBreakdown[src].paid++;
                sourceBreakdown[src].revenue += ev.amount || 0;
            }
        }
        const totalVisitors = (countByEvent.landing_page_view || 0) + (countByEvent.exam_page_view || 0);
        const uniqueCount = uniqueVisitors.size;
        const freeStarts = countByEvent.free_test_started || 0;
        const freeCompletions = countByEvent.free_test_completed || 0;
        const signupsCompleted = countByEvent.signup_completed || 0;
        const checkoutStarts = countByEvent.checkout_started || 0;
        const paidSummary = (0, payment_ledger_1.getVerifiedRevenueSummary)(cutoff);
        const totalRevenue = paidSummary.verifiedRevenueInr;
        const paidConversions = Math.max(paidSummary.verifiedPaidOrders, countByEvent.payment_success || 0);
        const pct = (num, den) => den > 0 ? Math.round((num / den) * 1000) / 10 : null;
        return res.json({
            success: true,
            windowDays: days,
            totalEvents: events.length,
            metrics: {
                totalPageViews: totalVisitors,
                uniqueVisitors: uniqueCount,
                freeTestViews: countByEvent.free_test_view || 0,
                freeTestStarts: freeStarts,
                freeTestCompletions: freeCompletions,
                signupStarted: countByEvent.signup_started || 0,
                signupCompleted: signupsCompleted,
                checkoutStarted: checkoutStarts,
                paymentSuccess: paidConversions,
                paymentFailed: countByEvent.payment_failed || 0,
                passActivated: countByEvent.pass_activated || 0,
                whatsappShareClicked: countByEvent.whatsapp_share_clicked || 0,
                totalRevenue,
                verifiedPaidOrders: paidSummary.verifiedPaidOrders,
            },
            conversions: {
                landingToTestStartPct: pct(freeStarts, uniqueCount || totalVisitors),
                testStartToCompletionPct: pct(freeCompletions, freeStarts),
                completionToSignupPct: pct(signupsCompleted, freeCompletions),
                signupToPaidPct: pct(paidConversions, signupsCompleted),
                overallVisitorToPaidPct: pct(paidConversions, uniqueCount || totalVisitors),
                revenuePerVisitor: (uniqueCount || totalVisitors) > 0
                    ? Math.round((totalRevenue / (uniqueCount || totalVisitors)) * 100) / 100
                    : null,
            },
            examBreakdown,
            sourceBreakdown: Object.entries(sourceBreakdown).map(([source, d]) => ({
                source,
                uniqueVisitors: d.visitors.size,
                starts: d.starts,
                paid: d.paid,
                revenue: d.revenue,
            })),
        });
    }
    catch (err) {
        console.error('[Analytics] Summary error:', err);
        return res.status(500).json({ error: 'Failed to compute analytics summary' });
    }
});
exports.default = router;
//# sourceMappingURL=analytics.js.map