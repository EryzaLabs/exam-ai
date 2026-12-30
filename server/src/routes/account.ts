import { Router, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { loadNotificationsStore, saveNotificationsStore } from '../services/notifications-store';

export const accountRouter = Router();

const DELETION_REQUESTS_FILE = path.resolve(process.cwd(), 'data/account_deletion_requests.json');

interface DeletionRequestRecord {
  requestId: string;
  uid: string;
  email?: string;
  status: 'pending_verification' | 'scheduled' | 'completed';
  requestedAt: string;
  retentionNotice: string;
}

function loadRequests(): DeletionRequestRecord[] {
  try {
    if (fs.existsSync(DELETION_REQUESTS_FILE)) {
      return JSON.parse(fs.readFileSync(DELETION_REQUESTS_FILE, 'utf8'));
    }
  } catch {}
  return [];
}

function saveRequests(list: DeletionRequestRecord[]): void {
  fs.mkdirSync(path.dirname(DELETION_REQUESTS_FILE), { recursive: true });
  const tmp = `${DELETION_REQUESTS_FILE}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf8');
  fs.renameSync(tmp, DELETION_REQUESTS_FILE);
}

/**
 * Google Play compliant account deletion request endpoint.
 * Removes device push tokens immediately and queues user-data cleanup while
 * disclosing financial/legal retention requirements for past payment records.
 */
accountRouter.post('/delete-request', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.body?.confirmed !== true) {
    return res.status(400).json({ error: 'Explicit confirmation required.' });
  }
  const uid = req.authUid!;

  // Immediately clear user's FCM device tokens
  const ntfStore = loadNotificationsStore();
  let removedTokens = 0;
  for (const [k, v] of Object.entries(ntfStore.tokens)) {
    if (v.uid === uid) {
      delete ntfStore.tokens[k];
      removedTokens++;
    }
  }
  if (removedTokens > 0) saveNotificationsStore(ntfStore);

  const list = loadRequests();
  const existing = list.find((r) => r.uid === uid && r.status !== 'completed');
  if (existing) {
    return res.json({ success: true, ...existing, removedTokens, alreadyPending: true });
  }

  const record: DeletionRequestRecord = {
    requestId: `del_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    uid,
    email: req.authEmail,
    status: 'pending_verification',
    requestedAt: new Date().toISOString(),
    retentionNotice:
      'Profile, preferences, and device tokens are queued for deletion. Completed payment/tax invoices are retained strictly as required by law.',
  };
  list.unshift(record);
  saveRequests(list);
  return res.status(201).json({ success: true, ...record, removedTokens });
});
