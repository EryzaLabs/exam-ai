import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { requireAdmin } from '../middleware/auth';
import { getVerifiedRevenueSummary } from '../services/payment-ledger';

const router = Router();

const DATA_DIR = path.resolve(__dirname, '../../data');
const EVENTS_FILE = path.join(DATA_DIR, 'analytics_events.jsonl');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export interface AnalyticsEventRecord {
  event: string;
  visitorId: string;
  uid?: string;
  exam_category?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  landing_page?: string;
  testId?: string;
  planId?: string;
  amount?: number;
  timestamp: string;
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

export function recordServerAnalyticsEvent(
  event: Omit<AnalyticsEventRecord, 'timestamp'>
): void {
  try {
    const record: AnalyticsEventRecord = {
      ...event,
      timestamp: new Date().toISOString(),
    };
    fs.appendFileSync(EVENTS_FILE, JSON.stringify(record) + '\n', 'utf8');
  } catch (err) {
    console.error('[Analytics] Server event write error:', err);
  }
}

router.post('/event', (req: Request, res: Response) => {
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

    const record: AnalyticsEventRecord = {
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

    fs.appendFileSync(EVENTS_FILE, JSON.stringify(record) + '\n', 'utf8');
    return res.json({ success: true });
  } catch (err: any) {
    console.error('[Analytics] Event write error:', err);
    return res.status(500).json({ error: 'Failed to record analytics event' });
  }
});

router.get('/summary', requireAdmin, (req: Request, res: Response) => {
  try {
    const days = Math.max(1, Math.min(365, parseInt(String(req.query.days || '30'), 10) || 30));
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;

    let events: AnalyticsEventRecord[] = [];
    if (fs.existsSync(EVENTS_FILE)) {
      const lines = fs.readFileSync(EVENTS_FILE, 'utf8').split('\n').filter(Boolean);
      for (const line of lines) {
        try {
          const ev = JSON.parse(line) as AnalyticsEventRecord;
          const ts = new Date(ev.timestamp).getTime();
          if (!isNaN(ts) && ts >= cutoff) {
            events.push(ev);
          }
        } catch {
          // Skip malformed line
        }
      }
    }

    const countByEvent: Record<string, number> = {};
    const uniqueVisitors = new Set<string>();
    const examBreakdown: Record<string, { views: number; starts: number; completions: number; paid: number }> = {};
    const sourceBreakdown: Record<string, { visitors: Set<string>; starts: number; paid: number; revenue: number }> = {};

    for (const ev of events) {
      countByEvent[ev.event] = (countByEvent[ev.event] || 0) + 1;
      uniqueVisitors.add(ev.visitorId);

      if (ev.exam_category) {
        const ex = ev.exam_category.toLowerCase();
        if (!examBreakdown[ex]) {
          examBreakdown[ex] = { views: 0, starts: 0, completions: 0, paid: 0 };
        }
        if (ev.event === 'exam_page_view' || ev.event === 'landing_page_view') examBreakdown[ex].views++;
        if (ev.event === 'free_test_started') examBreakdown[ex].starts++;
        if (ev.event === 'free_test_completed') examBreakdown[ex].completions++;
        if (ev.event === 'payment_success') examBreakdown[ex].paid++;
      }

      const src = ev.utm_source || 'direct';
      if (!sourceBreakdown[src]) {
        sourceBreakdown[src] = { visitors: new Set(), starts: 0, paid: 0, revenue: 0 };
      }
      sourceBreakdown[src].visitors.add(ev.visitorId);
      if (ev.event === 'free_test_started') sourceBreakdown[src].starts++;
      if (ev.event === 'payment_success') {
        sourceBreakdown[src].paid++;
        sourceBreakdown[src].revenue += ev.amount || 0;
      }
    }

    const totalVisitors =
      (countByEvent.landing_page_view || 0) + (countByEvent.exam_page_view || 0);
    const uniqueCount = uniqueVisitors.size;
    const freeStarts = countByEvent.free_test_started || 0;
    const freeCompletions = countByEvent.free_test_completed || 0;
    const signupsCompleted = countByEvent.signup_completed || 0;
    const checkoutStarts = countByEvent.checkout_started || 0;
    const paidSummary = getVerifiedRevenueSummary(cutoff);
    const totalRevenue = paidSummary.verifiedRevenueInr;
    const paidConversions = Math.max(paidSummary.verifiedPaidOrders, countByEvent.payment_success || 0);

    const pct = (num: number, den: number): number | null =>
      den > 0 ? Math.round((num / den) * 1000) / 10 : null;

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
        revenuePerVisitor:
          (uniqueCount || totalVisitors) > 0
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
  } catch (err: any) {
    console.error('[Analytics] Summary error:', err);
    return res.status(500).json({ error: 'Failed to compute analytics summary' });
  }
});

export default router;
