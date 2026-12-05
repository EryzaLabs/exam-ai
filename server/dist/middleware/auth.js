"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setTokenVerifierForTesting = setTokenVerifierForTesting;
exports.requireAuth = requireAuth;
exports.optionalAuth = optionalAuth;
exports.requireAdmin = requireAdmin;
const auth_1 = require("firebase-admin/auth");
const crypto_1 = __importDefault(require("crypto"));
const firebase_admin_1 = require("../firebase-admin");
let customTokenVerifier = null;
/**
 * Allows automated tests to inject a deterministic token verifier without live Firebase.
 */
function setTokenVerifierForTesting(verifier) {
    customTokenVerifier = verifier;
}
function getAdminEmails() {
    const raw = process.env.ADMIN_EMAILS || '';
    return new Set(raw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean));
}
function isUserAdmin(decoded) {
    if (decoded.admin === true)
        return true;
    if (decoded.email && getAdminEmails().has(decoded.email.toLowerCase())) {
        return true;
    }
    return false;
}
async function decodeBearerToken(req) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return null;
    }
    const token = authHeader.slice(7).trim();
    if (!token)
        return null;
    if (customTokenVerifier) {
        return await customTokenVerifier(token);
    }
    const adminApp = (0, firebase_admin_1.getFirebaseAdmin)();
    if (!adminApp) {
        throw new Error('Firebase Admin SDK is not initialized on server');
    }
    const decoded = await (0, auth_1.getAuth)(adminApp).verifyIdToken(token);
    return {
        uid: decoded.uid,
        email: decoded.email,
        admin: decoded.admin === true,
    };
}
/**
 * Requires a valid Firebase ID token in Authorization: Bearer <token>.
 */
async function requireAuth(req, res, next) {
    try {
        const decoded = await decodeBearerToken(req);
        if (!decoded) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        req.authUid = decoded.uid;
        req.authEmail = decoded.email;
        req.isAdmin = isUserAdmin(decoded);
        return next();
    }
    catch (err) {
        return res.status(401).json({ error: 'Invalid or expired authentication token' });
    }
}
/**
 * Populates auth context if Bearer token is provided; rejects invalid tokens,
 * but allows unauthenticated requests to proceed.
 */
async function optionalAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader)
        return next();
    try {
        const decoded = await decodeBearerToken(req);
        if (!decoded) {
            return res.status(401).json({ error: 'Invalid Authorization header format' });
        }
        req.authUid = decoded.uid;
        req.authEmail = decoded.email;
        req.isAdmin = isUserAdmin(decoded);
        return next();
    }
    catch {
        return res.status(401).json({ error: 'Invalid or expired authentication token' });
    }
}
/**
 * Strictly requires administrator privileges via either:
 * 1) x-admin-secret matching process.env.ADMIN_API_SECRET (timing-safe)
 * 2) Authenticated Firebase user with admin=true claim or email in ADMIN_EMAILS
 */
async function requireAdmin(req, res, next) {
    const adminSecret = process.env.ADMIN_API_SECRET;
    const providedSecret = req.headers['x-admin-secret'];
    if (adminSecret &&
        typeof providedSecret === 'string' &&
        providedSecret.length === adminSecret.length &&
        crypto_1.default.timingSafeEqual(Buffer.from(providedSecret), Buffer.from(adminSecret))) {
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
    }
    catch {
        return res.status(401).json({ error: 'Invalid or expired authentication token' });
    }
}
//# sourceMappingURL=auth.js.map