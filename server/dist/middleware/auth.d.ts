import { Request, Response, NextFunction } from 'express';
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
/**
 * Allows automated tests to inject a deterministic token verifier without live Firebase.
 */
export declare function setTokenVerifierForTesting(verifier: TokenVerifier | null): void;
/**
 * Requires a valid Firebase ID token in Authorization: Bearer <token>.
 */
export declare function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void | Response<any, Record<string, any>>>;
/**
 * Populates auth context if Bearer token is provided; rejects invalid tokens,
 * but allows unauthenticated requests to proceed.
 */
export declare function optionalAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void | Response<any, Record<string, any>>>;
/**
 * Strictly requires administrator privileges via either:
 * 1) x-admin-secret matching process.env.ADMIN_API_SECRET (timing-safe)
 * 2) Authenticated Firebase user with admin=true claim or email in ADMIN_EMAILS
 */
export declare function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void | Response<any, Record<string, any>>>;
export {};
//# sourceMappingURL=auth.d.ts.map