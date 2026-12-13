import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { requireAdmin, optionalAuth, AuthenticatedRequest } from '../middleware/auth';
import { getFirestoreAdmin } from '../firebase-admin';

const router = Router();

const DATA_ROOT = path.resolve(__dirname, '../../../');
const REPORTS_DIR = path.join(DATA_ROOT, 'user_reports');
const REPORTS_COLLECTION = 'question_reports';

if (!fs.existsSync(REPORTS_DIR)) {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
}

interface QuestionReport {
  id: string;
  userId: string;
  userEmail?: string;
  testId: string;
  testTitle?: string;
  filename?: string;
  questionId: string;
  questionNumber?: number;
  questionText: string;
  reportType: 'wrong_answer' | 'incorrect_question' | 'typo' | 'inappropriate' | 'other';
  description: string;
  timestamp: string;
  createdAt: number;
  status: 'pending' | 'reviewed' | 'resolved' | 'dismissed';
  adminNotes?: string;
}

async function loadAllReports(): Promise<QuestionReport[]> {
  const byId = new Map<string, QuestionReport>();

  try {
    if (fs.existsSync(REPORTS_DIR)) {
      const reportFiles = fs
        .readdirSync(REPORTS_DIR)
        .filter((f) => f.endsWith('.json') && f !== 'reports_log.jsonl');
      for (const file of reportFiles) {
        try {
          const parsed = JSON.parse(fs.readFileSync(path.join(REPORTS_DIR, file), 'utf-8'));
          if (parsed?.id) {
            if (!parsed.createdAt && parsed.timestamp) {
              parsed.createdAt = new Date(parsed.timestamp).getTime() || Date.now();
            }
            byId.set(parsed.id, parsed);
          }
        } catch {
          // ignore corrupt local file
        }
      }
    }
  } catch {
    // ignore disk read errors
  }

  try {
    const db = getFirestoreAdmin();
    if (db) {
      const snap = await db.collection(REPORTS_COLLECTION).orderBy('createdAt', 'desc').limit(500).get();
      for (const doc of snap.docs) {
        const d = doc.data() as QuestionReport;
        if (d?.id) {
          byId.set(d.id, d);
        } else {
          byId.set(doc.id, { ...d, id: doc.id });
        }
      }
    }
  } catch (err) {
    console.warn('[Reports] Firestore read warning:', (err as any)?.message || err);
  }

  const list = Array.from(byId.values());
  list.sort((a, b) => (b.createdAt || new Date(b.timestamp).getTime() || 0) - (a.createdAt || new Date(a.timestamp).getTime() || 0));
  return list;
}

/**
 * POST /api/reports/question - Submit a question/answer report
 */
router.post('/question', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      userId,
      userEmail,
      testId,
      testTitle,
      filename,
      questionId,
      questionNumber,
      questionText,
      reportType,
      description,
    } = req.body;

    if (!questionId || !reportType || !String(description || '').trim()) {
      return res.status(400).json({
        error: 'Missing required fields: questionId, reportType, description',
      });
    }

    const now = Date.now();
    const effectiveUserId = req.authUid || userId || 'guest';
    const report: QuestionReport = {
      id: `report_${now}_${Math.random().toString(36).slice(2, 11)}`,
      userId: String(effectiveUserId),
      userEmail: userEmail ? String(userEmail) : undefined,
      testId: String(testId || filename || 'unknown'),
      testTitle: testTitle ? String(testTitle) : undefined,
      filename: filename ? String(filename) : undefined,
      questionId: String(questionId),
      questionNumber: typeof questionNumber === 'number' ? questionNumber : undefined,
      questionText: String(questionText || ''),
      reportType,
      description: String(description).trim(),
      timestamp: new Date(now).toISOString(),
      createdAt: now,
      status: 'pending',
    };

    try {
      const db = getFirestoreAdmin();
      if (db) {
        const cleanDoc = Object.fromEntries(
          Object.entries(report).filter(([, v]) => v !== undefined)
        );
        await db.collection(REPORTS_COLLECTION).doc(report.id).set(cleanDoc);
      }
    } catch (err) {
      console.warn('[Reports] Firestore write warning:', (err as any)?.message || err);
    }

    const reportFilePath = path.join(REPORTS_DIR, `${report.id}.json`);
    fs.writeFileSync(reportFilePath, JSON.stringify(report, null, 2));

    const logFilePath = path.join(REPORTS_DIR, 'reports_log.jsonl');
    fs.appendFileSync(logFilePath, JSON.stringify(report) + '\n');

    console.log(`📝 New report submitted: ${report.id} by ${report.userEmail || report.userId}`);

    res.json({
      success: true,
      reportId: report.id,
      message: 'Report submitted successfully. Thank you for helping us improve!',
    });
  } catch (error: any) {
    console.error('Error submitting report:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/reports/stats - Get report statistics (admin only)
 */
router.get('/stats', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const reports = await loadAllReports();

    const stats = {
      total: reports.length,
      byStatus: {
        pending: reports.filter((r) => r.status === 'pending').length,
        reviewed: reports.filter((r) => r.status === 'reviewed').length,
        resolved: reports.filter((r) => r.status === 'resolved').length,
        dismissed: reports.filter((r) => r.status === 'dismissed').length,
      },
      byType: {
        wrong_answer: reports.filter((r) => r.reportType === 'wrong_answer').length,
        incorrect_question: reports.filter((r) => r.reportType === 'incorrect_question').length,
        typo: reports.filter((r) => r.reportType === 'typo').length,
        inappropriate: reports.filter((r) => r.reportType === 'inappropriate').length,
        other: reports.filter((r) => r.reportType === 'other').length,
      },
      recentReports: reports.slice(0, 10),
    };

    res.json(stats);
  } catch (error: any) {
    console.error('Error fetching report stats:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/reports - Get all reports (admin only)
 */
router.get('/', requireAdmin, async (req: Request, res: Response) => {
  try {
    const status = req.query.status as string;
    const reports = await loadAllReports();
    const filteredReports = status ? reports.filter((r) => r.status === status) : reports;

    res.json({
      total: filteredReports.length,
      reports: filteredReports,
    });
  } catch (error: any) {
    console.error('Error fetching reports:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * PATCH /api/reports/:reportId - Update report status (admin only)
 */
router.patch('/:reportId', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { reportId } = req.params;
    const { status, adminNotes } = req.body;
    if (!reportId || !/^[a-zA-Z0-9_-]+$/.test(reportId)) {
      return res.status(400).json({ error: 'Invalid reportId format' });
    }

    let report: QuestionReport | null = null;
    const reportFilePath = path.join(REPORTS_DIR, `${reportId}.json`);
    if (fs.existsSync(reportFilePath)) {
      report = JSON.parse(fs.readFileSync(reportFilePath, 'utf-8'));
    }

    const db = getFirestoreAdmin();
    if (!report && db) {
      const snap = await db.collection(REPORTS_COLLECTION).doc(reportId).get();
      if (snap.exists) {
        report = snap.data() as QuestionReport;
      }
    }

    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }

    if (status) report.status = status;
    if (adminNotes !== undefined) report.adminNotes = adminNotes;

    if (db) {
      await db.collection(REPORTS_COLLECTION).doc(reportId).set(
        Object.fromEntries(Object.entries(report).filter(([, v]) => v !== undefined)),
        { merge: true }
      );
    }

    fs.writeFileSync(reportFilePath, JSON.stringify(report, null, 2));

    res.json({
      success: true,
      report,
    });
  } catch (error: any) {
    console.error('Error updating report:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
