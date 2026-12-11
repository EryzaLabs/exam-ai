import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
declare const router: import("express-serve-static-core").Router;
export interface SubscriptionPlan {
    id: 'daily' | 'weekly' | 'notes_monthly' | 'mocks_monthly' | 'combo_monthly' | 'monthly' | 'lifetime' | 'ai_test' | 'tgt-series' | 'pgt-series';
    name: string;
    tagline: string;
    price: number;
    originalPrice: number;
    durationLabel: string;
    periodDays: number;
    badge?: string;
    popular?: boolean;
    bestValue?: boolean;
}
export declare const SUBSCRIPTION_PLANS: Record<string, SubscriptionPlan>;
export declare function resolvePlanAndPeriod(planId?: string, amount?: number): {
    plan: SubscriptionPlan;
    periodDays: number;
};
export declare function isCouponAllowedInEnv(code: string, env: string): boolean;
export interface CouponDefinition {
    code: string;
    discountType: 'free' | 'percent' | 'flat' | 'fixed_price';
    value: number;
    description: string;
    active: boolean;
    maxUsers?: number;
    allowedPlanIds?: string[];
}
export declare const COUPONS: Record<string, CouponDefinition>;
export declare const calculateDiscount: (coupon: CouponDefinition, basePrice?: number) => {
    discountAmount: number;
    finalAmount: number;
    isFree: boolean;
};
export declare const razorpayCreateOrderHandler: (req: AuthenticatedRequest, res: Response) => Promise<Response<any, Record<string, any>>>;
export declare const razorpayVerifyPaymentHandler: (req: AuthenticatedRequest, res: Response) => Promise<Response<any, Record<string, any>>>;
export declare const razorpayCreateQrHandler: (req: AuthenticatedRequest, res: Response) => Promise<Response<any, Record<string, any>>>;
export declare const razorpayQrStatusHandler: (req: AuthenticatedRequest, res: Response) => Promise<Response<any, Record<string, any>>>;
export default router;
//# sourceMappingURL=payment.d.ts.map