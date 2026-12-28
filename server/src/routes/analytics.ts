import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { AuthenticatedRequest, optionalAuth, requireAdmin } from '../middleware/auth';
import { getVerifiedRevenueSummary } from '../services/payment-ledger';
import { getFirestoreAdmin, getLocalSubscriptions } from '../firebase-admin';
import { loadDigitalOrders } from '../services/digital-books-store';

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

router.get('/me', optionalAuth, (req: AuthenticatedRequest, res: Response) => {
  return res.json({
    isAdmin: Boolean(req.isAdmin),
    uid: req.authUid || null,
    email: req.authEmail || null,
  });
});

router.get('/summary', requireAdmin, async (req: Request, res: Response) => {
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

    // Platform-wide user, subscription, and test-taking analytics
    const now = Date.now();
    const dayAgo = now - 24 * 60 * 60 * 1000;
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const monthAgo = now - 30 * 24 * 60 * 60 * 1000;

    const active24h = new Set<string>();
    const active7d = new Set<string>();
    const active30d = new Set<string>();

    for (const ev of events) {
      const ts = new Date(ev.timestamp).getTime();
      const actor = ev.uid || ev.visitorId;
      if (!actor || isNaN(ts)) continue;
      if (ts >= dayAgo) active24h.add(actor);
      if (ts >= weekAgo) active7d.add(actor);
      if (ts >= monthAgo) active30d.add(actor);
    }

    let totalUsers = 0;
    const testTakers = new Set<string>();
    let totalTestAttempts = 0;
    let testsToday = 0;
    let testsInProgress = 0;
    let accuracySum = 0;
    let accuracyCount = 0;
    const testStatsMap: Record<string, { title: string; attempts: number; accSum: number; accCount: number }> = {};

    // Subscriptions breakdown from local registry + Firestore
    const subsMap: Record<string, any> = { ...getLocalSubscriptions() };

    const db = getFirestoreAdmin();
    if (db) {
      try {
        const usersSnap = await db.collection('users').get();
        totalUsers = usersSnap.size;
        usersSnap.forEach((doc) => {
          const d = doc.data() || {};
          const uid = doc.id;
          const updatedMs = d.updatedAt ? Date.parse(String(d.updatedAt)) : NaN;
          if (!Number.isNaN(updatedMs)) {
            if (updatedMs >= dayAgo) active24h.add(uid);
            if (updatedMs >= weekAgo) active7d.add(uid);
            if (updatedMs >= monthAgo) active30d.add(uid);
          }
          if (Number(d?.stats?.totalTests || 0) > 0) {
            testTakers.add(uid);
          }
        });
      } catch (e) {
        console.warn('[Analytics] Users query failed:', (e as any)?.message || e);
      }

      try {
        const subsSnap = await db.collection('subscriptions').get();
        subsSnap.forEach((doc) => {
          if (!subsMap[doc.id]) subsMap[doc.id] = doc.data();
        });
      } catch (e) {
        console.warn('[Analytics] Subscriptions query failed:', (e as any)?.message || e);
      }

      try {
        const histSnap = await db.collectionGroup('history').get();
        totalTestAttempts = histSnap.size;
        histSnap.forEach((doc) => {
          const d = doc.data() || {};
          const uid = doc.ref.parent.parent?.id;
          if (uid) testTakers.add(uid);

          const tsRaw = d.completedAt || d.submittedAt || d.timestamp || d.createdAt;
          const tsMs = typeof tsRaw?.toMillis === 'function'
            ? tsRaw.toMillis()
            : tsRaw
            ? Date.parse(String(tsRaw))
            : NaN;
          if (!Number.isNaN(tsMs)) {
            if (uid) {
              if (tsMs >= dayAgo) active24h.add(uid);
              if (tsMs >= weekAgo) active7d.add(uid);
              if (tsMs >= monthAgo) active30d.add(uid);
            }
            if (tsMs >= dayAgo) testsToday++;
          }

          const acc = typeof d.accuracy === 'number' ? d.accuracy : null;
          if (acc !== null && Number.isFinite(acc)) {
            accuracySum += acc;
            accuracyCount++;
          }

          const key = String(d.testId || d.filename || d.title || 'unknown');
          const title = String(d.title || d.testTitle || d.filename || key);
          if (!testStatsMap[key]) {
            testStatsMap[key] = { title, attempts: 0, accSum: 0, accCount: 0 };
          }
          testStatsMap[key].attempts++;
          if (acc !== null && Number.isFinite(acc)) {
            testStatsMap[key].accSum += acc;
            testStatsMap[key].accCount++;
          }
        });
      } catch (e) {
        console.warn('[Analytics] History collectionGroup failed:', (e as any)?.message || e);
      }

      try {
        const activeSnap = await db.collectionGroup('active_tests').get();
        testsInProgress = activeSnap.size;
        activeSnap.forEach((doc) => {
          const uid = doc.ref.parent.parent?.id;
          if (uid) {
            testTakers.add(uid);
            const d = doc.data() || {};
            const upd = d.lastUpdated ? Number(d.lastUpdated) : NaN;
            if (!Number.isNaN(upd)) {
              if (upd >= dayAgo) active24h.add(uid);
              if (upd >= weekAgo) active7d.add(uid);
              if (upd >= monthAgo) active30d.add(uid);
            }
          }
        });
      } catch (e) {
        console.warn('[Analytics] Active tests collectionGroup failed:', (e as any)?.message || e);
      }
    }

    let activeSubscriptions = 0;
    const subscriptionsByPlan: Record<string, number> = {};
    for (const sub of Object.values(subsMap)) {
      if (!sub) continue;
      const isFlag = sub.isSubscribed === true || sub.status === 'active';
      const periodEnd = sub.currentPeriodEnd?.toMillis
        ? sub.currentPeriodEnd.toMillis()
        : Number(sub.currentPeriodEnd || 0);
      const isUnexpired = periodEnd > 0 ? periodEnd > now : true;
      if (isFlag && isUnexpired) {
        activeSubscriptions++;
        const pid = String(sub.planId || 'legacy').toLowerCase();
        subscriptionsByPlan[pid] = (subscriptionsByPlan[pid] || 0) + 1;
      }
    }

    const topTests = Object.entries(testStatsMap)
      .map(([testId, st]) => ({
        testId,
        title: st.title,
        attempts: st.attempts,
        avgAccuracy: st.accCount > 0 ? Math.round((st.accSum / st.accCount) * 10) / 10 : null,
      }))
      .sort((a, b) => b.attempts - a.attempts)
      .slice(0, 10);

    // Digital books (2027 PDF) sales summary
    const allDigitalOrders = Object.values(loadDigitalOrders());
    const paidDigitalOrders = allDigitalOrders.filter((o) => o.status === 'paid');
    const pendingDigitalOrders = allDigitalOrders.filter((o) => o.status !== 'paid');
    let digitalBooksRevenueInr = 0;
    let digitalBooksWindowRevenueInr = 0;
    let digitalBooksWindowPaid = 0;
    let enCopies = 0;
    let hiCopies = 0;
    for (const o of paidDigitalOrders) {
      const amt = Math.round((o.amountPaise || 0) / 100);
      digitalBooksRevenueInr += amt;
      const paidMs = Date.parse(o.paidAt || o.createdAt || '');
      if (!Number.isNaN(paidMs) && paidMs >= cutoff) {
        digitalBooksWindowPaid += 1;
        digitalBooksWindowRevenueInr += amt;
      }
      for (const s of o.skus || []) {
        if (s === 'ASTRA-DIGITAL-EN') enCopies += 1;
        if (s === 'ASTRA-DIGITAL-HI') hiCopies += 1;
      }
    }
    const recentPaidDigitalBooks = [...paidDigitalOrders]
      .sort((a, b) => String(b.paidAt || b.createdAt || '').localeCompare(String(a.paidAt || a.createdAt || '')))
      .slice(0, 25)
      .map((o) => ({
        id: o.id,
        buyerName: o.buyerName,
        email: o.email,
        phone: o.phone || '',
        skus: o.skus || [],
        amountInr: Math.round((o.amountPaise || 0) / 100),
        paidAt: o.paidAt || o.createdAt,
        gatewayPaymentId: o.gatewayPaymentId || null,
      }));

    return res.json({
      success: true,
      windowDays: days,
      totalEvents: events.length,
      digitalBooks: {
        totalOrders: allDigitalOrders.length,
        paidOrders: paidDigitalOrders.length,
        pendingOrders: pendingDigitalOrders.length,
        totalRevenue: digitalBooksRevenueInr,
        windowPaidOrders: digitalBooksWindowPaid,
        windowRevenue: digitalBooksWindowRevenueInr,
        editions: { EN: enCopies, HI: hiCopies },
        recentPaid: recentPaidDigitalBooks,
      },
      platform: {
        totalUsers,
        activeUsers24h: active24h.size,
        activeUsers7d: active7d.size,
        activeUsers30d: active30d.size,
        activeSubscriptions,
        subscriptionsByPlan,
        totalTestAttempts: Math.max(totalTestAttempts, freeCompletions),
        uniqueTestTakers: Math.max(testTakers.size, freeStarts),
        testsToday,
        testsInProgress,
        averageAccuracy: accuracyCount > 0 ? Math.round((accuracySum / accuracyCount) * 10) / 10 : null,
        topTests,
      },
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
