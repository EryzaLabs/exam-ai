import { Request, Response, NextFunction } from 'express';
import { getAuth } from 'firebase-admin/auth';
import crypto from 'crypto';
import { getFirebaseAdmin } from '../firebase-admin';

export interface AuthenticatedRequest extends Request {
  authUid?: string;
  authEmail?: string;
  isAdmin?: boolean;
}

export interface DecodedToken {
  uid: string;
  email?: string;
  admin?: boolean;
}

type TokenVerifier = (token: string) => Promise<DecodedToken>;
let customTokenVerifier: TokenVerifier | null = null;

/**
 * Allows automated tests to inject a deterministic token verifier without live Firebase.
 */
export function setTokenVerifierForTesting(verifier: TokenVerifier | null) {
  customTokenVerifier = verifier;
}

function getAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS || '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

function isUserAdmin(decoded: DecodedToken): boolean {
  if (decoded.admin === true) return true;
  if (decoded.email && getAdminEmails().has(decoded.email.toLowerCase())) {
    return true;
  }
  return false;
}

async function decodeBearerToken(req: Request): Promise<DecodedToken | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  if (customTokenVerifier) {
    return await customTokenVerifier(token);
  }

  const adminApp = getFirebaseAdmin();
  if (!adminApp) {
    throw new Error('Firebase Admin SDK is not initialized on server');
  }

  const decoded = await getAuth(adminApp).verifyIdToken(token);
  return {
    uid: decoded.uid,
    email: decoded.email,
    admin: decoded.admin === true,
  };
}

/**
 * Requires a valid Firebase ID token in Authorization: Bearer <token>.
 */
export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const decoded = await decodeBearerToken(req);
    if (!decoded) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    req.authUid = decoded.uid;
    req.authEmail = decoded.email;
    req.isAdmin = isUserAdmin(decoded);
    return next();
  } catch (err: any) {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

/**
 * Populates auth context if Bearer token is provided; rejects invalid tokens,
 * but allows unauthenticated requests to proceed.
 */
export async function optionalAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return next();

  try {
    const decoded = await decodeBearerToken(req);
    if (!decoded) {
      return res.status(401).json({ error: 'Invalid Authorization header format' });
    }
    req.authUid = decoded.uid;
    req.authEmail = decoded.email;
    req.isAdmin = isUserAdmin(decoded);
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

/**
 * Strictly requires administrator privileges via either:
 * 1) x-admin-secret matching process.env.ADMIN_API_SECRET (timing-safe)
 * 2) Authenticated Firebase user with admin=true claim or email in ADMIN_EMAILS
 */
export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const adminSecret = process.env.ADMIN_API_SECRET;
  const providedSecret = req.headers['x-admin-secret'];
  if (
    adminSecret &&
    typeof providedSecret === 'string' &&
    providedSecret.length === adminSecret.length &&
    crypto.timingSafeEqual(Buffer.from(providedSecret), Buffer.from(adminSecret))
  ) {
    req.isAdmin = true;
    return next();
  }

  try {
    const decoded = await decodeBearerToken(req);
    if (!decoded) {
      return res.status(401).json({ error: 'Administrator authentication required' });
    }
    if (!isUserAdmin(decoded)) {
      return res.status(403).json({ error: 'Forbidden: Administrator access required' });
    }
    req.authUid = decoded.uid;
    req.authEmail = decoded.email;
    req.isAdmin = true;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}
