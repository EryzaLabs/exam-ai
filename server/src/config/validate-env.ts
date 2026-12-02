import { getFirebaseAdmin } from '../firebase-admin';

export interface ProductionConfigValidation {
  valid: boolean;
  errors: string[];
}

export function validateProductionConfig(
  env: NodeJS.ProcessEnv = process.env
): ProductionConfigValidation {
  const errors: string[] = [];
  const isProdNode = (env.NODE_ENV || '').toLowerCase() === 'production';
  const cfEnv = (env.CASHFREE_ENV || 'SANDBOX').toUpperCase();

  if (!isProdNode && cfEnv !== 'PRODUCTION') {
    return { valid: true, errors: [] };
  }

  if (!env.GUEST_SESSION_SECRET || env.GUEST_SESSION_SECRET.length < 16) {
    errors.push('GUEST_SESSION_SECRET must be set (minimum 16 characters) in production');
  }

  if (cfEnv === 'PRODUCTION') {
    const appId = env.CASHFREE_PROD_APP_ID || env.CASHFREE_APP_ID;
    const secret = env.CASHFREE_PROD_SECRET_KEY || env.CASHFREE_SECRET_KEY;
    if (!appId || !secret) {
      errors.push('CASHFREE_PROD_APP_ID and CASHFREE_PROD_SECRET_KEY are required when CASHFREE_ENV=PRODUCTION');
    }
  }

  if (!env.ADMIN_EMAILS && !env.ADMIN_API_SECRET) {
    errors.push('ADMIN_EMAILS or ADMIN_API_SECRET must be configured in production');
  }

  if (isProdNode && !getFirebaseAdmin()) {
    errors.push('Firebase Admin SDK (FIREBASE_SERVICE_ACCOUNT or serviceAccountKey.json) must be initialized in production');
  }

  return { valid: errors.length === 0, errors };
}
