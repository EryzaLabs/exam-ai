import { Router, Request, Response } from 'express';
import {
  issueOrValidateGuestSession,
  linkGuestSessionToUser,
  getPrincipalQuotaStatus,
} from '../services/free-test-session';
import { AuthenticatedRequest, optionalAuth, requireAuth } from '../middleware/auth';

const router = Router();

function getClientIp(req: Request): string {
  return (
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.ip ||
    'unknown'
  );
}

router.post('/session', async (req: Request, res: Response) => {
  try {
    const existing =
      (req.headers['x-guest-session'] as string) ||
      (req.body?.token as string) ||
      null;
    const session = await issueOrValidateGuestSession(existing, getClientIp(req));
    return res.json({
      success: true,
      token: session.token,
      freeTestsUsed: session.freeTestsUsed,
      remainingFreeTests: session.remainingFreeTests,
      limit: 2,
    });
  } catch (err: any) {
    console.error('[GuestSession] Issue error:', err);
    return res.status(500).json({ error: 'Failed to create guest session' });
  }
});

router.get('/status', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const guestToken = (req.headers['x-guest-session'] as string) || null;
    const status = await getPrincipalQuotaStatus({
      uid: req.authUid,
      guestToken,
      ip: getClientIp(req),
    });
    return res.json({ success: true, ...status });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch quota status' });
  }
});

router.post('/link', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const guestToken =
      (req.headers['x-guest-session'] as string) ||
      (req.body?.guestToken as string) ||
      null;
    if (!req.authUid) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const result = await linkGuestSessionToUser(guestToken, req.authUid);
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to link guest session' });
  }
});

export default router;
