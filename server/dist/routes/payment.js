"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.razorpayQrStatusHandler = exports.razorpayCreateQrHandler = exports.razorpayVerifyPaymentHandler = exports.razorpayCreateOrderHandler = exports.calculateDiscount = exports.COUPONS = exports.SUBSCRIPTION_PLANS = void 0;
exports.resolvePlanAndPeriod = resolvePlanAndPeriod;
exports.isCouponAllowedInEnv = isCouponAllowedInEnv;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const razorpay_1 = __importDefault(require("razorpay"));
const firebase_admin_1 = require("../firebase-admin");
const ai_tests_1 = require("./ai-tests");
const auth_1 = require("../middleware/auth");
const payment_ledger_1 = require("../services/payment-ledger");
const analytics_1 = require("./analytics");
const referrals_1 = require("./referrals");
const router = (0, express_1.Router)();
// Cashfree Gateway Configuration
const getCashfreeConfig = () => {
    const env = (process.env.CASHFREE_ENV || 'SANDBOX').toUpperCase();
    const isProd = env === 'PRODUCTION';
    const appId = isProd
        ? process.env.CASHFREE_PROD_APP_ID || process.env.CASHFREE_APP_ID || ''
        : process.env.CASHFREE_TEST_APP_ID || process.env.CASHFREE_APP_ID || '';
    const secretKey = isProd
        ? process.env.CASHFREE_PROD_SECRET_KEY || process.env.CASHFREE_SECRET_KEY || ''
        : process.env.CASHFREE_TEST_SECRET_KEY || process.env.CASHFREE_SECRET_KEY || '';
    const apiVersion = process.env.CASHFREE_API_VERSION || '2023-08-01';
    const baseUrl = isProd
        ? 'https://api.cashfree.com/pg'
        : 'https://sandbox.cashfree.com/pg';
    return {
        appId,
        secretKey,
        env,
        apiVersion,
        baseUrl,
    };
};
exports.SUBSCRIPTION_PLANS = {
    ai_test: {
        id: 'ai_test',
        name: 'AI Custom Mock Test',
        tagline: '1 Instant AI Custom Mock Test',
        price: 9,
        originalPrice: 29,
        durationLabel: '1 Test',
        periodDays: 1,
        badge: 'Extra AI Test',
    },
    'tgt-series': {
        id: 'tgt-series',
        name: 'TGT Subject Pass',
        tagline: 'Complete TGT Subject Series Access',
        price: 199,
        originalPrice: 999,
        durationLabel: 'Lifetime',
        periodDays: 36500,
        badge: 'TGT Special',
    },
    'pgt-series': {
        id: 'pgt-series',
        name: 'PGT Subject Pass',
        tagline: 'Complete PGT Subject Series Access',
        price: 199,
        originalPrice: 999,
        durationLabel: 'Lifetime',
        periodDays: 36500,
        badge: 'PGT Special',
    },
    daily: {
        id: 'daily',
        name: 'Daily Pass',
        tagline: '24 Hours Full Access',
        price: 9,
        originalPrice: 49,
        durationLabel: '1 Day',
        periodDays: 1,
        badge: 'Quick Revision',
    },
    weekly: {
        id: 'weekly',
        name: 'Weekly Pass',
        tagline: '7 Days Intensive Prep',
        price: 49,
        originalPrice: 149,
        durationLabel: '7 Days',
        periodDays: 7,
        badge: 'Sprint Week',
    },
    notes_monthly: {
        id: 'notes_monthly',
        name: 'Daily PDFs & Chapterwise Mocks',
        tagline: 'Daily Study Notes PDFs + Chapterwise Mock Tests',
        price: 99,
        originalPrice: 299,
        durationLabel: '30 Days',
        periodDays: 30,
        badge: 'Notes + Chapterwise',
    },
    mocks_monthly: {
        id: 'mocks_monthly',
        name: 'All Mock Tests Monthly Pass',
        tagline: 'All 150+ Full Mocks, Topic Tests & Previous Year Papers',
        price: 79,
        originalPrice: 249,
        durationLabel: '30 Days',
        periodDays: 30,
        badge: 'All Mocks Only',
    },
    combo_monthly: {
        id: 'combo_monthly',
        name: 'All Mocks + Daily PDFs Combo',
        tagline: 'All Full Mocks + Daily Notes PDFs & Chapterwise Mocks',
        price: 149,
        originalPrice: 499,
        durationLabel: '30 Days',
        periodDays: 30,
        badge: 'Best Monthly Combo',
    },
    monthly: {
        id: 'monthly',
        name: 'Pro Monthly + Video Lectures',
        tagline: 'All Mocks + Daily PDFs + Daily Video Lectures',
        price: 299,
        originalPrice: 699,
        durationLabel: '30 Days',
        periodDays: 30,
        badge: 'With Video Lectures',
        popular: true,
    },
    lifetime: {
        id: 'lifetime',
        name: 'Complete App Lifetime Pass',
        tagline: 'Forever Complete App Access · Never Pay Again',
        price: 399,
        originalPrice: 999,
        durationLabel: 'Forever',
        periodDays: 36500,
        badge: 'LIFETIME · BEST VALUE',
        bestValue: true,
    },
};
function resolvePlanAndPeriod(planId, amount) {
    if (planId && exports.SUBSCRIPTION_PLANS[planId.toLowerCase()]) {
        const plan = exports.SUBSCRIPTION_PLANS[planId.toLowerCase()];
        return { plan, periodDays: plan.periodDays };
    }
    const amt = Math.round(Number(amount) || 0);
    if (amt === 9)
        return { plan: exports.SUBSCRIPTION_PLANS.daily, periodDays: 1 };
    if (amt === 79)
        return { plan: exports.SUBSCRIPTION_PLANS.mocks_monthly, periodDays: 30 };
    if (amt === 99)
        return { plan: exports.SUBSCRIPTION_PLANS.notes_monthly, periodDays: 30 };
    if (amt === 149)
        return { plan: exports.SUBSCRIPTION_PLANS.combo_monthly, periodDays: 30 };
    if (amt === 299)
        return { plan: exports.SUBSCRIPTION_PLANS.monthly, periodDays: 30 };
    if (amt === 399 || amt === 499)
        return { plan: exports.SUBSCRIPTION_PLANS.lifetime, periodDays: 36500 };
    return { plan: exports.SUBSCRIPTION_PLANS.lifetime, periodDays: 36500 };
}
const INTERNAL_COUPON_CODES = new Set([
    'ATROCIOUS2512',
]);
function isCouponAllowedInEnv(code, env) {
    const clean = code.trim().toUpperCase();
    if (!INTERNAL_COUPON_CODES.has(clean))
        return true;
    if (env !== 'PRODUCTION')
        return true;
    return process.env.ALLOW_INTERNAL_COUPONS === 'true';
}
exports.COUPONS = {
    'ATROCIOUS2512': {
        code: 'Atrocious2512',
        discountType: 'free',
        value: 100,
        description: '100% OFF • VIP Lifetime Full Premium Access',
        active: true,
    },
    'ATROCIOUS1': {
        code: 'Atrocious1',
        discountType: 'fixed_price',
        value: 1,
        description: 'Special ₹1 Access Pass • Pay ₹1 to Unlock Full Access',
        active: true,
    },
    'TEST1RS': {
        code: 'TEST1RS',
        discountType: 'fixed_price',
        value: 1,
        description: 'Special ₹1 Access Pass • Pay ₹1 to Unlock Full Access',
        active: true,
    },
    'RUPEE1': {
        code: 'RUPEE1',
        discountType: 'fixed_price',
        value: 1,
        description: 'Special ₹1 Access Pass • Pay ₹1 to Unlock Full Access',
        active: true,
    },
    'EXAMAI50': {
        code: 'EXAMAI50',
        discountType: 'percent',
        value: 50,
        description: '50% OFF • Special Aspirant Discount',
        active: true,
    },
    'EARLYBIRD': {
        code: 'EARLYBIRD',
        discountType: 'flat',
        value: 200,
        description: 'Flat ₹200 OFF • Early Bird Offer',
        active: true,
    },
    'CRACKIT49': {
        code: 'CRACKIT49',
        discountType: 'fixed_price',
        value: 49,
        description: 'First 49 Users • Pay ₹49 to Unlock Full Access',
        active: true,
        maxUsers: 49,
    },
    'CRACKIT99': {
        code: 'CRACKIT99',
        discountType: 'fixed_price',
        value: 99,
        description: 'Special ₹99 Access Pass • First 99 Users',
        active: true,
        maxUsers: 99,
    },
    'SAVE50': {
        code: 'SAVE50',
        discountType: 'flat',
        value: 50,
        description: 'Flat ₹50 OFF • Pro Monthly ₹299 → ₹249',
        active: true,
        allowedPlanIds: ['monthly'],
    },
    'MOCKS49': {
        code: 'MOCKS49',
        discountType: 'fixed_price',
        value: 49,
        description: 'Special ₹49 Offer • All Mock Tests Monthly Pass (₹79 → ₹49)',
        active: true,
        allowedPlanIds: ['mocks_monthly'],
    },
};
function getCouponPlanMismatchMessage(coupon) {
    if (coupon.allowedPlanIds?.includes('mocks_monthly')) {
        return `Coupon ${coupon.code} is only valid on the ₹79 All Mock Tests Monthly Pass`;
    }
    return `Coupon ${coupon.code} is only valid on the ₹299 Pro Monthly plan`;
}
function isCouponValidForPlan(coupon, planId) {
    if (!coupon.allowedPlanIds || coupon.allowedPlanIds.length === 0)
        return true;
    if (!planId)
        return false;
    return coupon.allowedPlanIds.includes(planId.toLowerCase());
}
function getCouponExhaustedMessage(coupon) {
    if (coupon.code === 'CRACKIT49') {
        return 'CRACKIT49 limit reached (first 49 users only). Use CRACKIT99 for ₹99!';
    }
    return `Coupon ${coupon.code} usage limit reached.`;
}
const calculateDiscount = (coupon, basePrice = 499) => {
    if (coupon.discountType === 'free') {
        return {
            discountAmount: basePrice,
            finalAmount: 0,
            isFree: true,
        };
    }
    if (coupon.discountType === 'fixed_price') {
        const finalAmount = Math.min(basePrice, Math.max(1, coupon.value));
        return {
            discountAmount: Math.max(0, basePrice - finalAmount),
            finalAmount,
            isFree: false,
        };
    }
    if (coupon.discountType === 'percent') {
        const discount = Math.round((basePrice * coupon.value) / 100);
        return {
            discountAmount: discount,
            finalAmount: Math.max(1, basePrice - discount),
            isFree: false,
        };
    }
    if (coupon.discountType === 'flat') {
        const discount = Math.min(basePrice - 1, coupon.value);
        return {
            discountAmount: discount,
            finalAmount: Math.max(1, basePrice - discount),
            isFree: false,
        };
    }
    return { discountAmount: 0, finalAmount: basePrice, isFree: false };
};
exports.calculateDiscount = calculateDiscount;
/**
 * POST /api/payment/create-order
 * Creates an order on Cashfree Payment Gateway and returns the payment_session_id
 */
/**
 * GET /api/payment/plans
 * Returns available subscription plans
 */
router.get('/plans', (_req, res) => {
    res.json({
        success: true,
        plans: Object.values(exports.SUBSCRIPTION_PLANS),
    });
});
router.post('/create-order', auth_1.optionalAuth, async (req, res) => {
    try {
        const { amount, currency = 'INR', customer_id, uid, customer_name = 'Aspirant', customer_email = 'aspirant@exam-ai.com', customer_phone = '9999999999', return_url, coupon_code, plan_id = 'lifetime', } = req.body;
        const requestedUid = uid || customer_id;
        if (req.authUid && requestedUid && req.authUid !== requestedUid && !req.isAdmin) {
            return res.status(403).json({ error: 'Forbidden: UID mismatch' });
        }
        const { appId, secretKey, env, apiVersion, baseUrl } = getCashfreeConfig();
        // Always resolve authoritative price from server-side plan catalog (prevent client price tampering)
        const { plan, periodDays } = resolvePlanAndPeriod(plan_id, amount);
        let finalAmount = plan.price;
        let appliedCouponCode;
        if (coupon_code) {
            const cleanCoupon = String(coupon_code).trim().toUpperCase();
            const coupon = exports.COUPONS[cleanCoupon];
            if (!coupon || !coupon.active || !isCouponAllowedInEnv(cleanCoupon, env)) {
                return res.status(400).json({ error: 'Invalid or unavailable coupon code' });
            }
            if (!isCouponValidForPlan(coupon, plan.id)) {
                return res.status(400).json({ error: getCouponPlanMismatchMessage(coupon) });
            }
            if (!(0, payment_ledger_1.isCouponQuotaAvailable)(coupon.code, coupon.maxUsers, requestedUid || req.authUid)) {
                return res.status(400).json({ error: getCouponExhaustedMessage(coupon) });
            }
            const { finalAmount: calcAmount, isFree } = (0, exports.calculateDiscount)(coupon, plan.price);
            if (isFree || calcAmount <= 0) {
                return res.status(400).json({
                    error: 'Use /api/payment/redeem-coupon for 100% free coupons',
                });
            }
            finalAmount = calcAmount;
            appliedCouponCode = cleanCoupon;
        }
        if (finalAmount <= 0) {
            return res.status(400).json({ error: 'Valid order amount is required' });
        }
        const timestamp = Date.now();
        const randomSuffix = Math.random().toString(36).substring(2, 7);
        const orderId = `order_${timestamp}_${randomSuffix}`;
        const customerId = req.authUid || requestedUid || `cust_${timestamp}_${Math.random().toString(36).substring(2, 6)}`;
        await (0, payment_ledger_1.createOrderRecord)({
            orderId,
            uid: customerId,
            planId: plan.id,
            planName: plan.name,
            periodDays,
            expectedAmount: finalAmount,
            currency: String(currency || 'INR').toUpperCase(),
            subject: req.body.subject,
            couponCode: appliedCouponCode,
        });
        const cleanPhone = (customer_phone || '').toString().replace(/\D/g, '').slice(-10);
        const validPhone = cleanPhone.length === 10 ? cleanPhone : '9999999999';
        // Prepare Cashfree API payload according to v2023-08-01 specs
        const orderPayload = {
            order_id: orderId,
            order_amount: finalAmount,
            order_currency: currency,
            customer_details: {
                customer_id: customerId,
                customer_phone: validPhone,
                customer_name: customer_name || 'Aspirant',
                customer_email: customer_email || 'aspirant@exam-ai.com',
            },
            order_meta: {
                return_url: return_url && return_url.startsWith('https://')
                    ? return_url
                    : env === 'PRODUCTION'
                        ? 'https://exambc.alaotach.com/premium?order_id={order_id}'
                        : 'https://payments-test.cashfree.com/return?order_id={order_id}',
            },
            order_note: `${plan.name} - Astra Exam AI Premium Pass`,
        };
        console.log(`[Cashfree] Creating order ${orderId} for ₹${finalAmount} on ${baseUrl}`);
        const response = await fetch(`${baseUrl}/orders`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-client-id': appId,
                'x-client-secret': secretKey,
                'x-api-version': apiVersion,
            },
            body: JSON.stringify(orderPayload),
        });
        const data = await response.json();
        if (!response.ok) {
            console.error('[Cashfree] Order creation error response:', data);
            // If credentials fail in Sandbox / Dev mode, provide sandbox test session
            if (data?.type === 'authentication_error' && env !== 'PRODUCTION') {
                console.warn('[Cashfree] Warning: Cashfree Sandbox returned authentication_error. Providing sandbox test fallback session. To use real Cashfree Sandbox, please set your CASHFREE_APP_ID and CASHFREE_SECRET_KEY in server/.env.');
                return res.json({
                    order_id: orderId,
                    payment_session_id: `sandbox_session_${timestamp}_${randomSuffix}`,
                    order_status: 'ACTIVE',
                    order_amount: finalAmount,
                    order_currency: currency,
                    is_sandbox_fallback: true,
                    message: 'Cashfree Sandbox session generated (Place your merchant CASHFREE_APP_ID & CASHFREE_SECRET_KEY in server/.env for live Cashfree transactions)',
                });
            }
            return res.status(response.status).json({
                error: data.message || 'Failed to create order with Cashfree',
                details: data,
            });
        }
        console.log(`[Cashfree] Order created successfully. Session ID: ${data.payment_session_id}`);
        const paymentLink = env === 'PRODUCTION'
            ? `https://payments.cashfree.com/order/#/${data.payment_session_id}`
            : `https://payments-test.cashfree.com/order/#/${data.payment_session_id}`;
        res.json({
            order_id: data.order_id,
            payment_session_id: data.payment_session_id,
            payment_link: paymentLink,
            order_status: data.order_status,
            order_amount: data.order_amount,
            order_currency: data.order_currency,
            cf_order_id: data.cf_order_id,
            cashfree_env: env === 'PRODUCTION' ? 'production' : 'sandbox',
        });
    }
    catch (error) {
        console.error('[Cashfree] Exception in create-order:', error);
        res.status(500).json({ error: error.message || 'Internal server error creating payment order' });
    }
});
/**
 * POST /api/payment/verify
 * Verifies the status of an order on Cashfree and writes subscription to Firestore
 */
router.post('/verify', auth_1.optionalAuth, async (req, res) => {
    try {
        const { order_id, uid } = req.body;
        if (!order_id) {
            return res.status(400).json({ success: false, message: 'order_id is required' });
        }
        const { appId, secretKey, env, apiVersion, baseUrl } = getCashfreeConfig();
        const persistedOrder = await (0, payment_ledger_1.getOrderRecord)(String(order_id));
        // Ownership check against authenticated user if available
        if (req.authUid && persistedOrder && persistedOrder.uid !== req.authUid && !req.isAdmin) {
            return res.status(403).json({
                success: false,
                message: 'Forbidden: Order belongs to a different account',
            });
        }
        console.log(`[Cashfree] Verifying order ${order_id} on ${baseUrl}`);
        const response = await fetch(`${baseUrl}/orders/${encodeURIComponent(order_id)}`, {
            method: 'GET',
            headers: {
                'x-client-id': appId,
                'x-client-secret': secretKey,
                'x-api-version': apiVersion,
            },
        });
        const data = await response.json();
        if (!response.ok) {
            console.error('[Cashfree] Verification failed:', data);
            if (data?.type === 'authentication_error' && env !== 'PRODUCTION') {
                console.log(`[Cashfree] Sandbox verification simulated for ${order_id}`);
                const ownerUid = persistedOrder?.uid || req.authUid || uid;
                if (ownerUid) {
                    const { plan, periodDays } = persistedOrder
                        ? { plan: resolvePlanAndPeriod(persistedOrder.planId, persistedOrder.expectedAmount).plan, periodDays: persistedOrder.periodDays }
                        : resolvePlanAndPeriod(req.body.plan_id, 499);
                    const claim = await (0, payment_ledger_1.claimOrderForGrant)({
                        orderId: String(order_id),
                        paidAmount: persistedOrder?.expectedAmount ?? plan.price,
                        currency: 'INR',
                        fallbackUid: ownerUid,
                        fallbackPlanId: plan.id,
                        fallbackPlanName: plan.name,
                        fallbackPeriodDays: periodDays,
                        fallbackSubject: persistedOrder?.subject || req.body.subject,
                    });
                    if (claim.claimed && claim.order) {
                        await (0, firebase_admin_1.recordBackendSubscription)({
                            uid: claim.order.uid,
                            orderId: claim.order.orderId,
                            amount: claim.order.verifiedAmount ?? claim.order.expectedAmount,
                            periodDays: claim.order.periodDays,
                            planId: claim.order.planId,
                            planName: claim.order.planName,
                            subject: claim.order.subject,
                        });
                        if (claim.order.planId === 'ai_test' || Number(claim.order.expectedAmount) === 9) {
                            (0, ai_tests_1.addPaidAiCredit)(claim.order.uid, 1);
                        }
                    }
                }
                return res.json({
                    success: true,
                    order_id,
                    order_status: 'PAID',
                    message: 'Cashfree Sandbox payment verified (test mode)',
                });
            }
            return res.status(response.status).json({
                success: false,
                message: data.message || 'Unable to fetch order status',
                data,
            });
        }
        console.log(`[Cashfree] Order ${order_id} status: ${data.order_status}`);
        const isPaid = data.order_status === 'PAID';
        if (isPaid) {
            // Never allow client req.body.uid to hijack an order owned by another customer_id
            const gatewayOwnerUid = data.customer_details?.customer_id;
            const authoritativeUid = persistedOrder?.uid || gatewayOwnerUid || req.authUid || uid;
            if (req.authUid && authoritativeUid && authoritativeUid !== req.authUid && !req.isAdmin) {
                return res.status(403).json({
                    success: false,
                    message: 'Forbidden: Order ownership mismatch',
                });
            }
            if (uid && authoritativeUid && uid !== authoritativeUid) {
                return res.status(403).json({
                    success: false,
                    message: 'Forbidden: Provided UID does not match order owner',
                });
            }
            const fallbackResolved = resolvePlanAndPeriod(req.body.plan_id, data.order_amount);
            const claim = await (0, payment_ledger_1.claimOrderForGrant)({
                orderId: data.order_id,
                paidAmount: Number(data.order_amount || 0),
                currency: data.order_currency || 'INR',
                fallbackUid: authoritativeUid,
                fallbackPlanId: fallbackResolved.plan.id,
                fallbackPlanName: fallbackResolved.plan.name,
                fallbackPeriodDays: fallbackResolved.periodDays,
                fallbackSubject: req.body.subject,
            });
            if (!claim.claimed && !claim.alreadyProcessed) {
                return res.status(400).json({
                    success: false,
                    order_id: data.order_id,
                    order_status: data.order_status,
                    message: claim.reason || 'Order verification failed integrity check',
                });
            }
            if (claim.claimed && claim.order) {
                await (0, firebase_admin_1.recordBackendSubscription)({
                    uid: claim.order.uid,
                    orderId: claim.order.orderId,
                    amount: claim.order.verifiedAmount ?? data.order_amount,
                    currency: data.order_currency,
                    customerEmail: data.customer_details?.customer_email,
                    customerPhone: data.customer_details?.customer_phone,
                    periodDays: claim.order.periodDays,
                    planId: claim.order.planId,
                    planName: claim.order.planName,
                    subject: claim.order.subject,
                });
                if (claim.order.planId === 'ai_test') {
                    (0, ai_tests_1.addPaidAiCredit)(claim.order.uid, 1);
                }
                (0, analytics_1.recordServerAnalyticsEvent)({
                    event: 'payment_success',
                    visitorId: claim.order.uid,
                    uid: claim.order.uid,
                    planId: claim.order.planId,
                    amount: claim.order.verifiedAmount ?? Number(data.order_amount),
                });
                (0, analytics_1.recordServerAnalyticsEvent)({
                    event: 'pass_activated',
                    visitorId: claim.order.uid,
                    uid: claim.order.uid,
                    planId: claim.order.planId,
                });
                (0, referrals_1.markReferralConverted)(claim.order.uid);
            }
        }
        res.json({
            success: isPaid,
            order_id: data.order_id,
            order_status: data.order_status,
            order_amount: data.order_amount,
            order_currency: data.order_currency,
            message: isPaid ? 'Payment verified successfully' : `Order status: ${data.order_status}`,
            details: data,
        });
    }
    catch (error) {
        console.error('[Cashfree] Exception in verify order:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});
/**
 * GET /api/payment/status/:orderId
 * Fetch full order and payment details for a given order ID
 */
router.get('/status/:orderId', async (req, res) => {
    try {
        const { orderId } = req.params;
        if (!orderId) {
            return res.status(400).json({ error: 'Order ID is required' });
        }
        const { appId, secretKey, apiVersion, baseUrl } = getCashfreeConfig();
        const orderRes = await fetch(`${baseUrl}/orders/${encodeURIComponent(orderId)}`, {
            method: 'GET',
            headers: {
                'x-client-id': appId,
                'x-client-secret': secretKey,
                'x-api-version': apiVersion,
            },
        });
        const orderData = await orderRes.json();
        // Fetch payments for the order as well
        const paymentsRes = await fetch(`${baseUrl}/orders/${encodeURIComponent(orderId)}/payments`, {
            method: 'GET',
            headers: {
                'x-client-id': appId,
                'x-client-secret': secretKey,
                'x-api-version': apiVersion,
            },
        });
        const paymentsData = paymentsRes.ok ? await paymentsRes.json() : [];
        res.json({
            order: orderData,
            payments: paymentsData,
        });
    }
    catch (error) {
        console.error('[Cashfree] Exception in get status:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * POST /api/payment/validate-coupon
 * Verifies coupon validity and calculates discount
 */
router.post('/validate-coupon', (req, res) => {
    try {
        const { code } = req.body;
        if (!code || typeof code !== 'string') {
            return res.status(400).json({ valid: false, error: 'Please enter a coupon code' });
        }
        const cleanCode = code.trim().toUpperCase();
        const coupon = exports.COUPONS[cleanCode];
        const { env } = getCashfreeConfig();
        if (!coupon || !coupon.active || !isCouponAllowedInEnv(cleanCode, env)) {
            return res.status(404).json({ valid: false, error: 'Invalid or expired coupon code' });
        }
        if (!(0, payment_ledger_1.isCouponQuotaAvailable)(coupon.code, coupon.maxUsers, req.body?.uid)) {
            return res.status(400).json({ valid: false, error: getCouponExhaustedMessage(coupon) });
        }
        const { amount, plan_id } = req.body;
        const resolvedPlanId = plan_id ? String(plan_id).toLowerCase() : undefined;
        if (!isCouponValidForPlan(coupon, resolvedPlanId)) {
            return res.status(400).json({
                valid: false,
                error: getCouponPlanMismatchMessage(coupon),
            });
        }
        let basePrice = 499;
        if (amount)
            basePrice = Number(amount);
        else if (resolvedPlanId && exports.SUBSCRIPTION_PLANS[resolvedPlanId]) {
            basePrice = exports.SUBSCRIPTION_PLANS[resolvedPlanId].price;
        }
        const { discountAmount, finalAmount, isFree } = (0, exports.calculateDiscount)(coupon, basePrice);
        return res.json({
            valid: true,
            code: coupon.code,
            discountType: coupon.discountType,
            discountValue: coupon.value,
            discountAmount,
            finalAmount,
            isFree,
            description: coupon.description,
        });
    }
    catch (error) {
        console.error('Error validating coupon:', error);
        res.status(500).json({ valid: false, error: error.message });
    }
});
/**
 * POST /api/payment/redeem-coupon
 * Direct redemption for 100% free / VIP coupons (e.g. Atrocious2512)
 */
router.post('/redeem-coupon', auth_1.optionalAuth, async (req, res) => {
    try {
        const { code, uid, customer_email, customer_phone, plan_id } = req.body;
        const targetUid = req.authUid || uid;
        if (!targetUid) {
            return res.status(400).json({ success: false, error: 'Please log in to redeem your coupon code' });
        }
        if (req.authUid && uid && req.authUid !== uid && !req.isAdmin) {
            return res.status(403).json({ success: false, error: 'Forbidden: UID mismatch' });
        }
        if (!code || typeof code !== 'string') {
            return res.status(400).json({ success: false, error: 'Coupon code is required' });
        }
        const cleanCode = code.trim().toUpperCase();
        const coupon = exports.COUPONS[cleanCode];
        const { env } = getCashfreeConfig();
        if (!coupon || !coupon.active || !isCouponAllowedInEnv(cleanCode, env)) {
            return res.status(404).json({ success: false, error: 'Invalid or expired coupon code' });
        }
        const { plan, periodDays } = resolvePlanAndPeriod(plan_id, 499);
        if (!isCouponValidForPlan(coupon, plan.id)) {
            return res.status(400).json({
                success: false,
                error: getCouponPlanMismatchMessage(coupon),
            });
        }
        const { discountAmount, finalAmount, isFree } = (0, exports.calculateDiscount)(coupon, plan.price);
        if (isFree) {
            // 100% Free VIP activation directly in Firestore via Admin SDK
            const orderId = `coupon_${cleanCode.toLowerCase()}_${Date.now()}`;
            const activated = await (0, firebase_admin_1.recordBackendSubscription)({
                uid: targetUid,
                orderId,
                amount: 0,
                currency: 'INR',
                customerEmail: customer_email || '',
                customerPhone: customer_phone || '',
                periodDays: plan.id === 'lifetime' ? 36500 : periodDays,
                planId: plan.id,
                planName: plan.name,
            });
            if (!activated) {
                return res.status(500).json({ success: false, error: 'Failed to activate coupon subscription' });
            }
            console.log(`[Coupon] User ${uid} redeemed 100% free coupon ${coupon.code}`);
            return res.json({
                success: true,
                isFree: true,
                code: coupon.code,
                message: `🎉 Coupon '${coupon.code}' applied! 100% Full Lifetime Premium Access activated.`,
            });
        }
        // For partial discount coupons, return discounted price info
        return res.json({
            success: true,
            isFree: false,
            code: coupon.code,
            discountAmount,
            finalAmount,
            message: `Coupon '${coupon.code}' applied. New amount: ₹${finalAmount}`,
        });
    }
    catch (error) {
        console.error('Error redeeming coupon:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});
/**
 * POST /api/payment/webhook
 * Cashfree webhook handler for real-time order/payment notifications
 */
router.post('/webhook', async (req, res) => {
    try {
        const signature = req.headers['x-webhook-signature'];
        const timestamp = req.headers['x-webhook-timestamp'];
        const rawBody = req.rawBody;
        const { secretKey, env } = getCashfreeConfig();
        // Always require webhook signature verification when secretKey is configured or in PRODUCTION
        if (secretKey || env === 'PRODUCTION') {
            if (!signature || !timestamp || !rawBody || !secretKey) {
                console.warn('[Cashfree Webhook] Missing webhook signature headers, rawBody, or secret key');
                return res.status(401).json({ error: 'Missing webhook signature' });
            }
            // Replay protection: verify webhook timestamp is within +/- 5 minutes
            const parsedTs = Number(timestamp);
            if (!Number.isFinite(parsedTs)) {
                return res.status(401).json({ error: 'Invalid webhook timestamp' });
            }
            const tsMs = parsedTs < 1e12 ? parsedTs * 1000 : parsedTs;
            if (Math.abs(Date.now() - tsMs) > 5 * 60 * 1000) {
                console.warn('[Cashfree Webhook] Stale webhook timestamp rejected');
                return res.status(401).json({ error: 'Stale webhook timestamp (replay protection)' });
            }
            const signatureData = timestamp + rawBody;
            const computedSignature = crypto_1.default
                .createHmac('sha256', secretKey)
                .update(signatureData)
                .digest('base64');
            const sigBuf = Buffer.from(signature, 'utf8');
            const compBuf = Buffer.from(computedSignature, 'utf8');
            if (sigBuf.length !== compBuf.length || !crypto_1.default.timingSafeEqual(sigBuf, compBuf)) {
                console.warn('[Cashfree Webhook] Signature mismatch');
                return res.status(401).json({ error: 'Invalid webhook signature' });
            }
            console.log('[Cashfree Webhook] Verified signature for event:', req.body?.type || req.body?.event);
        }
        const eventType = req.body?.type || req.body?.event;
        const orderData = req.body?.data?.order || req.body?.data;
        const paymentData = req.body?.data?.payment;
        const refundData = req.body?.data?.refund;
        const isPaidEvent = eventType === 'PAYMENT_SUCCESS_WEBHOOK' ||
            eventType === 'ORDER_PAID' ||
            paymentData?.payment_status === 'SUCCESS' ||
            orderData?.order_status === 'PAID';
        const isRefundOrDisputeEvent = eventType === 'REFUND_STATUS_WEBHOOK' ||
            eventType === 'DISPUTE_CREATED' ||
            eventType === 'CHARGEBACK_CREATED' ||
            refundData?.refund_status === 'SUCCESS';
        const isFailedEvent = eventType === 'PAYMENT_FAILED_WEBHOOK' ||
            eventType === 'ORDER_FAILED' ||
            paymentData?.payment_status === 'FAILED';
        if (isPaidEvent) {
            const targetUid = req.body?.data?.customer_details?.customer_id ||
                orderData?.customer_details?.customer_id;
            const orderId = orderData?.order_id || paymentData?.order_id;
            const amount = Number(orderData?.order_amount || paymentData?.payment_amount || 0);
            const currency = orderData?.order_currency || paymentData?.payment_currency || 'INR';
            if (orderId) {
                const persisted = await (0, payment_ledger_1.getOrderRecord)(orderId);
                const authoritativeUid = persisted?.uid || targetUid;
                const fallback = resolvePlanAndPeriod(undefined, amount || 499);
                const claim = await (0, payment_ledger_1.claimOrderForGrant)({
                    orderId,
                    paidAmount: amount,
                    currency,
                    fallbackUid: authoritativeUid,
                    fallbackPlanId: fallback.plan.id,
                    fallbackPlanName: fallback.plan.name,
                    fallbackPeriodDays: fallback.periodDays,
                });
                if (claim.alreadyProcessed) {
                    return res.status(200).json({ status: 'ok', received: true, duplicate: true });
                }
                if (!claim.claimed || !claim.order) {
                    console.warn(`[Cashfree Webhook] Claim rejected for ${orderId}: ${claim.reason}`);
                    return res.status(400).json({ error: claim.reason || 'Order claim rejected' });
                }
                await (0, firebase_admin_1.recordBackendSubscription)({
                    uid: claim.order.uid,
                    orderId: claim.order.orderId,
                    amount: claim.order.verifiedAmount ?? amount,
                    currency,
                    customerEmail: req.body?.data?.customer_details?.customer_email,
                    customerPhone: req.body?.data?.customer_details?.customer_phone,
                    periodDays: claim.order.periodDays,
                    planId: claim.order.planId,
                    planName: claim.order.planName,
                    subject: claim.order.subject,
                });
                if (claim.order.planId === 'ai_test') {
                    (0, ai_tests_1.addPaidAiCredit)(claim.order.uid, 1);
                }
                (0, analytics_1.recordServerAnalyticsEvent)({
                    event: 'payment_success',
                    visitorId: claim.order.uid,
                    uid: claim.order.uid,
                    planId: claim.order.planId,
                    amount: claim.order.verifiedAmount ?? amount,
                });
                (0, analytics_1.recordServerAnalyticsEvent)({
                    event: 'pass_activated',
                    visitorId: claim.order.uid,
                    uid: claim.order.uid,
                    planId: claim.order.planId,
                });
                (0, referrals_1.markReferralConverted)(claim.order.uid);
            }
        }
        else if (isRefundOrDisputeEvent) {
            const orderId = orderData?.order_id || paymentData?.order_id || refundData?.order_id;
            if (orderId) {
                const updatedOrder = await (0, payment_ledger_1.markOrderRefundedOrFailed)(orderId, 'REFUNDED', eventType);
                const ownerUid = updatedOrder?.uid ||
                    req.body?.data?.customer_details?.customer_id ||
                    orderData?.customer_details?.customer_id;
                if (ownerUid) {
                    await (0, firebase_admin_1.revokeBackendSubscription)(ownerUid, orderId, 'refunded');
                }
            }
        }
        else if (isFailedEvent) {
            const orderId = orderData?.order_id || paymentData?.order_id;
            if (orderId) {
                const updatedOrder = await (0, payment_ledger_1.markOrderRefundedOrFailed)(orderId, 'FAILED', eventType);
                (0, analytics_1.recordServerAnalyticsEvent)({
                    event: 'payment_failed',
                    visitorId: updatedOrder?.uid || 'unknown',
                    uid: updatedOrder?.uid,
                    planId: updatedOrder?.planId,
                });
            }
        }
        res.status(200).json({ status: 'ok', received: true });
    }
    catch (error) {
        console.error('[Cashfree Webhook] Error processing webhook:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * GET /api/payment/subscription-status/:uid
 * Checks subscription status across local disk registry and Firestore
 */
router.get('/subscription-status/:uid', async (req, res) => {
    try {
        const { uid } = req.params;
        if (!uid) {
            return res.status(400).json({ isSubscribed: false, error: 'UID required' });
        }
        const isPeriodActive = (sub) => {
            if (!sub)
                return false;
            const isFlagActive = sub.isSubscribed === true || sub.status === 'active';
            if (!isFlagActive)
                return false;
            const rawPeriodEnd = sub.currentPeriodEnd?.toMillis
                ? sub.currentPeriodEnd.toMillis()
                : sub.currentPeriodEnd;
            if (rawPeriodEnd !== undefined && rawPeriodEnd !== null) {
                return Number(rawPeriodEnd) > Date.now();
            }
            if (sub.expiresAt) {
                const parsed = Date.parse(sub.expiresAt);
                if (!Number.isNaN(parsed))
                    return parsed > Date.now();
            }
            return false;
        };
        // 1. Check Firestore first if initialized (authoritative source across deploys/manual upgrades)
        try {
            const db = (0, firebase_admin_1.getFirestoreAdmin)();
            if (db) {
                const docSnap = await db.doc(`subscriptions/${uid}`).get();
                if (docSnap.exists) {
                    const d = docSnap.data();
                    if (isPeriodActive(d)) {
                        (0, firebase_admin_1.saveLocalSubscription)(uid, d);
                        return res.json({
                            isSubscribed: true,
                            status: 'active',
                            source: 'firestore',
                            subscription: d,
                        });
                    }
                }
            }
        }
        catch (e) { }
        // 2. Check local persistent disk registry (with expiry enforcement)
        const localSubs = (0, firebase_admin_1.getLocalSubscriptions)();
        if (isPeriodActive(localSubs[uid])) {
            return res.json({
                isSubscribed: true,
                status: 'active',
                source: 'local',
                subscription: localSubs[uid],
            });
        }
        // 3. Self-heal interrupted Razorpay checkouts (e.g. mobile UPI app switch before JS callback)
        try {
            const reconciled = await reconcileRazorpayOrdersForUid(uid);
            if (reconciled) {
                const refreshed = (0, firebase_admin_1.getLocalSubscriptions)()[uid];
                if (isPeriodActive(refreshed)) {
                    return res.json({
                        isSubscribed: true,
                        status: 'active',
                        source: 'razorpay_reconcile',
                        subscription: refreshed,
                    });
                }
            }
        }
        catch (e) {
            console.warn('[Razorpay] Reconcile check skipped:', e?.message || e);
        }
        return res.json({ isSubscribed: false, status: 'inactive' });
    }
    catch (error) {
        console.error('Error checking subscription status:', error);
        res.status(500).json({ isSubscribed: false, error: error.message });
    }
});
const UPI_CLAIMS_FILE = path_1.default.resolve(process.cwd(), 'data/upi_claims.json');
function loadUpiClaims() {
    try {
        if (fs_1.default.existsSync(UPI_CLAIMS_FILE)) {
            const parsed = JSON.parse(fs_1.default.readFileSync(UPI_CLAIMS_FILE, 'utf8'));
            return Array.isArray(parsed) ? parsed : [];
        }
    }
    catch { }
    return [];
}
function saveUpiClaims(claims) {
    const dir = path_1.default.dirname(UPI_CLAIMS_FILE);
    if (!fs_1.default.existsSync(dir))
        fs_1.default.mkdirSync(dir, { recursive: true });
    const tmp = `${UPI_CLAIMS_FILE}.tmp.${process.pid}`;
    fs_1.default.writeFileSync(tmp, JSON.stringify(claims, null, 2), 'utf8');
    fs_1.default.renameSync(tmp, UPI_CLAIMS_FILE);
}
router.get('/upi-config', (_req, res) => {
    const upiId = (process.env.MERCHANT_UPI_ID || '').trim();
    return res.json({
        enabled: true,
        upiId,
        payeeName: process.env.MERCHANT_UPI_NAME || 'Astra Exam AI',
    });
});
router.post('/manual-claim', auth_1.optionalAuth, async (req, res) => {
    try {
        const { uid, utr, plan_id = 'monthly', coupon_code, subject, customer_email, customer_phone } = req.body || {};
        const targetUid = req.authUid || uid;
        if (!targetUid || typeof targetUid !== 'string') {
            return res.status(400).json({ error: 'Please log in before submitting a payment UTR' });
        }
        if (req.authUid && uid && req.authUid !== uid && !req.isAdmin) {
            return res.status(403).json({ error: 'Forbidden: UID mismatch' });
        }
        const cleanUtr = String(utr || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (cleanUtr.length < 8 || cleanUtr.length > 28) {
            return res.status(400).json({ error: 'Please enter a valid 8–28 character UPI UTR / Reference ID' });
        }
        const claims = loadUpiClaims();
        if (claims.some((c) => c.utr === cleanUtr && c.status !== 'rejected')) {
            return res.status(409).json({ error: 'This UTR / Reference ID has already been submitted' });
        }
        const { env } = getCashfreeConfig();
        const { plan, periodDays } = resolvePlanAndPeriod(plan_id);
        let expectedAmount = plan.price;
        let appliedCoupon;
        if (coupon_code) {
            const cleanCoupon = String(coupon_code).trim().toUpperCase();
            const coupon = exports.COUPONS[cleanCoupon];
            if (!coupon || !coupon.active || !isCouponAllowedInEnv(cleanCoupon, env)) {
                return res.status(400).json({ error: 'Invalid or unavailable coupon code' });
            }
            if (!isCouponValidForPlan(coupon, plan.id)) {
                return res.status(400).json({ error: getCouponPlanMismatchMessage(coupon) });
            }
            if (!(0, payment_ledger_1.isCouponQuotaAvailable)(coupon.code, coupon.maxUsers, targetUid)) {
                return res.status(400).json({ error: getCouponExhaustedMessage(coupon) });
            }
            const { finalAmount, isFree } = (0, exports.calculateDiscount)(coupon, plan.price);
            if (isFree || finalAmount <= 0) {
                return res.status(400).json({ error: 'Use /api/payment/redeem-coupon for free coupons' });
            }
            expectedAmount = finalAmount;
            appliedCoupon = cleanCoupon;
        }
        const claim = {
            claimId: `upi_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            uid: targetUid,
            utr: cleanUtr,
            planId: plan.id,
            planName: plan.name,
            periodDays,
            expectedAmount,
            couponCode: appliedCoupon,
            subject: subject ? String(subject) : undefined,
            customerEmail: customer_email ? String(customer_email) : undefined,
            customerPhone: customer_phone ? String(customer_phone) : undefined,
            status: 'pending',
            createdAt: new Date().toISOString(),
        };
        claims.unshift(claim);
        saveUpiClaims(claims);
        return res.json({
            success: true,
            claimId: claim.claimId,
            expectedAmount: claim.expectedAmount,
            message: 'UTR submitted! Your pass will be activated shortly after verification.',
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to submit UPI claim' });
    }
});
router.get('/manual-claims', auth_1.requireAdmin, (_req, res) => {
    const claims = loadUpiClaims();
    return res.json({ success: true, claims });
});
router.post('/manual-claims/:claimId/approve', auth_1.requireAdmin, async (req, res) => {
    try {
        const claims = loadUpiClaims();
        const claim = claims.find((c) => c.claimId === req.params.claimId);
        if (!claim)
            return res.status(404).json({ error: 'UPI claim not found' });
        if (claim.status === 'approved') {
            return res.json({ success: true, alreadyApproved: true, claim });
        }
        const orderId = `upi_order_${claim.utr}`;
        await (0, payment_ledger_1.createOrderRecord)({
            orderId,
            uid: claim.uid,
            planId: claim.planId,
            planName: claim.planName,
            periodDays: claim.periodDays,
            expectedAmount: claim.expectedAmount,
            currency: 'INR',
            subject: claim.subject,
            couponCode: claim.couponCode,
        });
        const claimed = await (0, payment_ledger_1.claimOrderForGrant)({
            orderId,
            paidAmount: claim.expectedAmount,
            currency: 'INR',
            fallbackUid: claim.uid,
            fallbackPlanId: claim.planId,
            fallbackPlanName: claim.planName,
            fallbackPeriodDays: claim.periodDays,
            fallbackSubject: claim.subject,
        });
        if (claimed.claimed && claimed.order) {
            await (0, firebase_admin_1.recordBackendSubscription)({
                uid: claimed.order.uid,
                orderId: claimed.order.orderId,
                amount: claim.expectedAmount,
                currency: 'INR',
                customerEmail: claim.customerEmail,
                customerPhone: claim.customerPhone,
                periodDays: claim.periodDays,
                planId: claim.planId,
                planName: claim.planName,
                subject: claim.subject,
            });
            if (claim.planId === 'ai_test') {
                (0, ai_tests_1.addPaidAiCredit)(claim.uid, 1);
            }
            (0, analytics_1.recordServerAnalyticsEvent)({
                event: 'payment_success',
                visitorId: claim.uid,
                uid: claim.uid,
                planId: claim.planId,
                amount: claim.expectedAmount,
            });
            (0, analytics_1.recordServerAnalyticsEvent)({
                event: 'pass_activated',
                visitorId: claim.uid,
                uid: claim.uid,
                planId: claim.planId,
            });
            (0, referrals_1.markReferralConverted)(claim.uid);
        }
        claim.status = 'approved';
        claim.reviewedAt = new Date().toISOString();
        saveUpiClaims(claims);
        return res.json({ success: true, claim });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to approve UPI claim' });
    }
});
router.post('/manual-claims/:claimId/reject', auth_1.requireAdmin, (req, res) => {
    const claims = loadUpiClaims();
    const claim = claims.find((c) => c.claimId === req.params.claimId);
    if (!claim)
        return res.status(404).json({ error: 'UPI claim not found' });
    claim.status = 'rejected';
    claim.reviewedAt = new Date().toISOString();
    claim.rejectionReason = req.body?.reason ? String(req.body.reason) : 'UTR could not be verified';
    saveUpiClaims(claims);
    return res.json({ success: true, claim });
});
const razorpayCreateOrderHandler = async (req, res) => {
    try {
        const keyId = process.env.RAZORPAY_KEY_ID || '';
        const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
        if (!keyId || !keySecret) {
            return res.status(500).json({ error: 'Razorpay credentials not configured on server' });
        }
        const { amount, currency = 'INR', receipt, uid, customer_id, plan_id, coupon_code, subject, } = req.body || {};
        const requestedUid = uid || customer_id;
        if (req.authUid && requestedUid && req.authUid !== requestedUid && !req.isAdmin) {
            return res.status(403).json({ error: 'Forbidden: UID mismatch' });
        }
        const { env } = getCashfreeConfig();
        let finalAmountRupees;
        let amountPaise;
        let plan = exports.SUBSCRIPTION_PLANS.lifetime;
        let periodDays = 36500;
        let appliedCouponCode;
        if (plan_id) {
            const resolved = resolvePlanAndPeriod(plan_id, amount ? Number(amount) : undefined);
            plan = resolved.plan;
            periodDays = resolved.periodDays;
            finalAmountRupees = plan.price;
            if (coupon_code) {
                const cleanCoupon = String(coupon_code).trim().toUpperCase();
                const coupon = exports.COUPONS[cleanCoupon];
                if (!coupon || !coupon.active || !isCouponAllowedInEnv(cleanCoupon, env)) {
                    return res.status(400).json({ error: 'Invalid or unavailable coupon code' });
                }
                if (!isCouponValidForPlan(coupon, plan.id)) {
                    return res.status(400).json({ error: getCouponPlanMismatchMessage(coupon) });
                }
                if (!(0, payment_ledger_1.isCouponQuotaAvailable)(coupon.code, coupon.maxUsers, requestedUid || req.authUid)) {
                    return res.status(400).json({ error: getCouponExhaustedMessage(coupon) });
                }
                const { finalAmount: calcAmount, isFree } = (0, exports.calculateDiscount)(coupon, plan.price);
                if (isFree || calcAmount <= 0) {
                    return res.status(400).json({
                        error: 'Use /api/payment/redeem-coupon for 100% free coupons',
                    });
                }
                finalAmountRupees = calcAmount;
                appliedCouponCode = cleanCoupon;
            }
            amountPaise = Math.round(finalAmountRupees * 100);
        }
        else {
            amountPaise = Math.round(Number(amount));
            finalAmountRupees = Math.round((amountPaise / 100) * 100) / 100;
        }
        if (!Number.isFinite(amountPaise) || amountPaise < 100) {
            return res.status(400).json({
                error: 'Minimum order amount is 100 paise (₹1)',
            });
        }
        const cleanCurrency = String(currency || 'INR').toUpperCase();
        const customerId = req.authUid || requestedUid || `cust_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const razorpay = new razorpay_1.default({ key_id: keyId, key_secret: keySecret });
        const rzpOrder = await razorpay.orders.create({
            amount: amountPaise,
            currency: cleanCurrency,
            receipt: String(receipt || `rcpt_${Date.now()}`).slice(0, 40),
            notes: {
                uid: customerId,
                plan_id: plan.id,
                ...(subject ? { subject: String(subject) } : {}),
            },
        });
        await (0, payment_ledger_1.createOrderRecord)({
            orderId: rzpOrder.id,
            uid: customerId,
            planId: plan.id,
            planName: plan.name,
            periodDays,
            expectedAmount: finalAmountRupees,
            currency: cleanCurrency,
            subject,
            couponCode: appliedCouponCode,
        });
        return res.json({
            order_id: rzpOrder.id,
            amount: rzpOrder.amount,
            currency: rzpOrder.currency,
            key_id: keyId,
        });
    }
    catch (error) {
        const statusCode = error?.statusCode === 401 ? 401 : 500;
        console.error('[Razorpay] Create order error:', error?.error || error?.message || error);
        return res.status(statusCode).json({
            error: error?.error?.description || error?.message || 'Failed to create Razorpay order',
        });
    }
};
exports.razorpayCreateOrderHandler = razorpayCreateOrderHandler;
const razorpayVerifyPaymentHandler = async (req, res) => {
    try {
        const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
        if (!keySecret) {
            return res.status(500).json({ success: false, error: 'Razorpay secret not configured on server' });
        }
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature, uid, plan_id, subject, customer_email, customer_phone, } = req.body || {};
        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
            return res.status(400).json({
                success: false,
                error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required',
            });
        }
        const expectedSignature = crypto_1.default
            .createHmac('sha256', keySecret)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest('hex');
        const providedBuf = Buffer.from(String(razorpay_signature), 'utf8');
        const expectedBuf = Buffer.from(expectedSignature, 'utf8');
        if (providedBuf.length !== expectedBuf.length ||
            !crypto_1.default.timingSafeEqual(providedBuf, expectedBuf)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid Razorpay payment signature',
            });
        }
        const persistedOrder = await (0, payment_ledger_1.getOrderRecord)(String(razorpay_order_id));
        const authoritativeUid = persistedOrder?.uid || req.authUid || uid;
        if (req.authUid && authoritativeUid && authoritativeUid !== req.authUid && !req.isAdmin) {
            return res.status(403).json({
                success: false,
                error: 'Forbidden: Order ownership mismatch',
            });
        }
        if (authoritativeUid) {
            const fallbackResolved = resolvePlanAndPeriod(plan_id || persistedOrder?.planId, persistedOrder?.expectedAmount);
            const claim = await (0, payment_ledger_1.claimOrderForGrant)({
                orderId: String(razorpay_order_id),
                paidAmount: persistedOrder?.expectedAmount ?? fallbackResolved.plan.price,
                currency: persistedOrder?.currency || 'INR',
                fallbackUid: authoritativeUid,
                fallbackPlanId: fallbackResolved.plan.id,
                fallbackPlanName: fallbackResolved.plan.name,
                fallbackPeriodDays: fallbackResolved.periodDays,
                fallbackSubject: subject || persistedOrder?.subject,
            });
            if (claim.claimed && claim.order && !claim.alreadyProcessed) {
                await (0, firebase_admin_1.recordBackendSubscription)({
                    uid: claim.order.uid,
                    orderId: claim.order.orderId,
                    amount: claim.order.verifiedAmount ?? claim.order.expectedAmount,
                    currency: claim.order.currency || 'INR',
                    customerEmail: customer_email || req.authEmail || '',
                    customerPhone: customer_phone || '',
                    periodDays: claim.order.periodDays,
                    planId: claim.order.planId,
                    planName: claim.order.planName,
                    subject: claim.order.subject,
                });
                if (claim.order.planId === 'ai_test' || Number(claim.order.expectedAmount) === 9) {
                    (0, ai_tests_1.addPaidAiCredit)(claim.order.uid, 1);
                }
                (0, analytics_1.recordServerAnalyticsEvent)({
                    event: 'payment_success',
                    visitorId: claim.order.uid,
                    uid: claim.order.uid,
                    planId: claim.order.planId,
                    amount: claim.order.verifiedAmount ?? claim.order.expectedAmount,
                });
                (0, referrals_1.markReferralConverted)(claim.order.uid);
            }
        }
        return res.json({
            success: true,
            order_id: razorpay_order_id,
            payment_id: razorpay_payment_id,
            message: 'Payment verified and subscription activated',
        });
    }
    catch (error) {
        console.error('[Razorpay] Verify payment error:', error);
        return res.status(500).json({
            success: false,
            error: error?.message || 'Failed to verify Razorpay payment',
        });
    }
};
exports.razorpayVerifyPaymentHandler = razorpayVerifyPaymentHandler;
const razorpayReconcileLastAttempt = new Map();
async function grantFromRazorpayOrder(order, payment) {
    const orderId = String(order?.id || payment?.order_id || '');
    if (!orderId)
        return false;
    const persistedOrder = await (0, payment_ledger_1.getOrderRecord)(orderId);
    const notesUid = order?.notes?.uid || payment?.notes?.uid;
    const authoritativeUid = persistedOrder?.uid || (notesUid ? String(notesUid) : '');
    if (!authoritativeUid)
        return false;
    const paidRupees = Number(order?.amount_paid ?? order?.amount ?? payment?.amount ?? 0) / 100;
    const planHint = order?.notes?.plan_id || payment?.notes?.plan_id || persistedOrder?.planId;
    const resolved = resolvePlanAndPeriod(planHint ? String(planHint) : undefined, paidRupees || persistedOrder?.expectedAmount);
    const claim = await (0, payment_ledger_1.claimOrderForGrant)({
        orderId,
        paidAmount: paidRupees || persistedOrder?.expectedAmount || resolved.plan.price,
        currency: String(order?.currency || payment?.currency || 'INR').toUpperCase(),
        fallbackUid: authoritativeUid,
        fallbackPlanId: resolved.plan.id,
        fallbackPlanName: resolved.plan.name,
        fallbackPeriodDays: persistedOrder?.periodDays ?? resolved.periodDays,
        fallbackSubject: order?.notes?.subject || persistedOrder?.subject,
    });
    if (claim.claimed && claim.order && !claim.alreadyProcessed) {
        await (0, firebase_admin_1.recordBackendSubscription)({
            uid: claim.order.uid,
            orderId: claim.order.orderId,
            amount: claim.order.verifiedAmount ?? claim.order.expectedAmount,
            currency: claim.order.currency || 'INR',
            customerEmail: payment?.email || '',
            customerPhone: payment?.contact || '',
            periodDays: claim.order.periodDays,
            planId: claim.order.planId,
            planName: claim.order.planName,
            subject: claim.order.subject,
        });
        if (claim.order.planId === 'ai_test' || Number(claim.order.expectedAmount) === 9) {
            (0, ai_tests_1.addPaidAiCredit)(claim.order.uid, 1);
        }
        (0, analytics_1.recordServerAnalyticsEvent)({
            event: 'payment_success',
            visitorId: claim.order.uid,
            uid: claim.order.uid,
            planId: claim.order.planId,
            amount: claim.order.verifiedAmount ?? claim.order.expectedAmount,
        });
        (0, referrals_1.markReferralConverted)(claim.order.uid);
        return true;
    }
    return Boolean(claim.alreadyProcessed);
}
async function reconcileRazorpayOrdersForUid(uid, force = false) {
    const keyId = process.env.RAZORPAY_KEY_ID || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    if (!keyId || !keySecret || !uid)
        return false;
    const last = razorpayReconcileLastAttempt.get(uid) || 0;
    if (!force && Date.now() - last < 30_000)
        return false;
    razorpayReconcileLastAttempt.set(uid, Date.now());
    const razorpay = new razorpay_1.default({ key_id: keyId, key_secret: keySecret });
    const list = await razorpay.orders.all({ count: 50 });
    const items = Array.isArray(list?.items) ? list.items : [];
    let activatedAny = false;
    for (const ord of items) {
        if (ord?.status === 'paid' && String(ord?.notes?.uid || '') === uid) {
            const ok = await grantFromRazorpayOrder(ord);
            if (ok)
                activatedAny = true;
        }
    }
    // Also reconcile pending Razorpay QRv2 orders (QR payments have no Razorpay order_id)
    try {
        const db = (0, firebase_admin_1.getFirestoreAdmin)();
        if (db) {
            const pendingSnap = await db
                .collection('payment_orders')
                .where('uid', '==', uid)
                .where('entitlementGranted', '==', false)
                .limit(10)
                .get();
            const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
            for (const docSnap of pendingSnap.docs) {
                const po = docSnap.data();
                const qrId = String(po?.orderId || docSnap.id || '');
                if (!qrId.startsWith('qr_'))
                    continue;
                const payRes = await fetch(`https://api.razorpay.com/v1/payments/qr_codes/${encodeURIComponent(qrId)}/payments`, { headers: { Authorization: `Basic ${basicAuth}` } });
                const payData = await payRes.json().catch(() => ({}));
                const qrPayments = Array.isArray(payData?.items) ? payData.items : [];
                const captured = qrPayments.find((p) => p?.status === 'captured' || p?.status === 'authorized');
                if (!captured)
                    continue;
                const fallbackResolved = resolvePlanAndPeriod(po?.planId || captured?.notes?.plan_id, po?.expectedAmount || Number(captured.amount || 0) / 100);
                const claim = await (0, payment_ledger_1.claimOrderForGrant)({
                    orderId: qrId,
                    paidAmount: po?.expectedAmount ?? fallbackResolved.plan.price,
                    currency: 'INR',
                    fallbackUid: uid,
                    fallbackPlanId: fallbackResolved.plan.id,
                    fallbackPlanName: fallbackResolved.plan.name,
                    fallbackPeriodDays: fallbackResolved.periodDays,
                    fallbackSubject: po?.subject || captured?.notes?.subject,
                });
                if (claim.claimed && claim.order && !claim.alreadyProcessed) {
                    await (0, firebase_admin_1.recordBackendSubscription)({
                        uid: claim.order.uid,
                        orderId: claim.order.orderId,
                        amount: claim.order.verifiedAmount ?? claim.order.expectedAmount,
                        currency: 'INR',
                        customerEmail: captured?.email || captured?.notes?.customer_email || '',
                        customerPhone: captured?.contact || captured?.notes?.customer_phone || '',
                        periodDays: claim.order.periodDays,
                        planId: claim.order.planId,
                        planName: claim.order.planName,
                        subject: claim.order.subject,
                    });
                    activatedAny = true;
                }
            }
        }
    }
    catch (qrErr) {
        console.warn('[Razorpay] QR reconcile skipped:', qrErr?.message || qrErr);
    }
    return activatedAny;
}
router.post('/razorpay/verify-order', auth_1.optionalAuth, async (req, res) => {
    try {
        const keyId = process.env.RAZORPAY_KEY_ID || '';
        const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
        if (!keyId || !keySecret) {
            return res.status(500).json({ success: false, error: 'Razorpay not configured' });
        }
        const orderId = String(req.body?.order_id || '').trim();
        if (!orderId) {
            return res.status(400).json({ success: false, error: 'order_id is required' });
        }
        const razorpay = new razorpay_1.default({ key_id: keyId, key_secret: keySecret });
        const ord = await razorpay.orders.fetch(orderId);
        if (ord?.status === 'paid') {
            const activated = await grantFromRazorpayOrder(ord);
            return res.json({ success: true, order_status: 'PAID', activated });
        }
        return res.json({ success: false, order_status: ord?.status || 'CREATED' });
    }
    catch (error) {
        console.error('[Razorpay] verify-order error:', error);
        return res.status(500).json({ success: false, error: error?.message || 'Failed to verify Razorpay order' });
    }
});
router.post('/razorpay/webhook', async (req, res) => {
    try {
        const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET || '';
        const signature = String(req.headers['x-razorpay-signature'] || '');
        const rawBody = req.rawBody;
        if (webhookSecret && signature && rawBody) {
            const expected = crypto_1.default.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
            const a = Buffer.from(signature, 'utf8');
            const b = Buffer.from(expected, 'utf8');
            if (a.length !== b.length || !crypto_1.default.timingSafeEqual(a, b)) {
                return res.status(401).json({ error: 'Invalid Razorpay webhook signature' });
            }
        }
        else if (process.env.RAZORPAY_WEBHOOK_SECRET) {
            return res.status(401).json({ error: 'Missing Razorpay webhook signature' });
        }
        const event = req.body?.event;
        const paymentEntity = req.body?.payload?.payment?.entity;
        const orderEntity = req.body?.payload?.order?.entity;
        if (event === 'payment.captured' || event === 'order.paid') {
            const orderId = orderEntity?.id || paymentEntity?.order_id;
            if (orderId) {
                const keyId = process.env.RAZORPAY_KEY_ID || '';
                const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
                let fetchedOrder = orderEntity;
                if (!fetchedOrder && keyId && keySecret) {
                    const razorpay = new razorpay_1.default({ key_id: keyId, key_secret: keySecret });
                    fetchedOrder = await razorpay.orders.fetch(orderId).catch(() => null);
                }
                await grantFromRazorpayOrder(fetchedOrder || { id: orderId, amount_paid: paymentEntity?.amount, currency: paymentEntity?.currency, notes: paymentEntity?.notes }, paymentEntity);
            }
        }
        return res.status(200).json({ status: 'ok' });
    }
    catch (error) {
        console.error('[Razorpay Webhook] Error:', error);
        return res.status(500).json({ error: error?.message || 'Webhook failed' });
    }
});
const razorpayCreateQrHandler = async (req, res) => {
    try {
        const keyId = process.env.RAZORPAY_KEY_ID || '';
        const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
        if (!keyId || !keySecret) {
            return res.status(500).json({ error: 'Razorpay credentials not configured on server' });
        }
        const { amount, uid, customer_id, plan_id, coupon_code, subject, customer_name, customer_email, customer_phone, } = req.body || {};
        const requestedUid = uid || customer_id;
        if (req.authUid && requestedUid && req.authUid !== requestedUid && !req.isAdmin) {
            return res.status(403).json({ error: 'Forbidden: UID mismatch' });
        }
        const { env } = getCashfreeConfig();
        let finalAmountRupees;
        let amountPaise;
        let plan = exports.SUBSCRIPTION_PLANS.lifetime;
        let periodDays = 36500;
        let appliedCouponCode;
        if (plan_id) {
            const resolved = resolvePlanAndPeriod(plan_id, amount ? Number(amount) : undefined);
            plan = resolved.plan;
            periodDays = resolved.periodDays;
            finalAmountRupees = plan.price;
            if (coupon_code) {
                const cleanCoupon = String(coupon_code).trim().toUpperCase();
                const coupon = exports.COUPONS[cleanCoupon];
                if (!coupon || !coupon.active || !isCouponAllowedInEnv(cleanCoupon, env)) {
                    return res.status(400).json({ error: 'Invalid or unavailable coupon code' });
                }
                if (!isCouponValidForPlan(coupon, plan.id)) {
                    return res.status(400).json({ error: getCouponPlanMismatchMessage(coupon) });
                }
                if (!(0, payment_ledger_1.isCouponQuotaAvailable)(coupon.code, coupon.maxUsers, requestedUid || req.authUid)) {
                    return res.status(400).json({ error: getCouponExhaustedMessage(coupon) });
                }
                const { finalAmount: calcAmount, isFree } = (0, exports.calculateDiscount)(coupon, plan.price);
                if (isFree || calcAmount <= 0) {
                    return res.status(400).json({ error: 'Use /api/payment/redeem-coupon for 100% free coupons' });
                }
                finalAmountRupees = calcAmount;
                appliedCouponCode = cleanCoupon;
            }
            amountPaise = Math.round(finalAmountRupees * 100);
        }
        else {
            amountPaise = Math.round(Number(amount));
            finalAmountRupees = Math.round((amountPaise / 100) * 100) / 100;
        }
        if (!Number.isFinite(amountPaise) || amountPaise < 100) {
            return res.status(400).json({ error: 'Minimum order amount is 100 paise (₹1)' });
        }
        const customerId = req.authUid || requestedUid || `cust_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const cleanName = String(customer_name || 'Aspirant').trim().slice(0, 50) || 'Aspirant';
        const cleanEmail = String(customer_email || req.authEmail || '').trim();
        const cleanDigits = String(customer_phone || '').replace(/\D/g, '').slice(-10);
        const cleanContact = cleanDigits.length === 10 ? `+91${cleanDigits}` : '';
        // Create/fetch Razorpay Customer so Razorpay Dashboard shows Customer Details instead of <nil>
        let rzpCustomerId;
        if (cleanEmail || cleanContact) {
            try {
                const custRes = await fetch('https://api.razorpay.com/v1/customers', {
                    method: 'POST',
                    headers: {
                        Authorization: `Basic ${basicAuth}`,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        name: cleanName,
                        ...(cleanEmail ? { email: cleanEmail } : {}),
                        ...(cleanContact ? { contact: cleanContact } : {}),
                        fail_existing: '0',
                    }),
                });
                const custData = await custRes.json().catch(() => ({}));
                if (custRes.ok && custData?.id) {
                    rzpCustomerId = custData.id;
                }
            }
            catch {
                // Non-fatal: still create QR even if customer lookup fails
            }
        }
        const rzpRes = await fetch('https://api.razorpay.com/v1/payments/qr_codes', {
            method: 'POST',
            headers: {
                Authorization: `Basic ${basicAuth}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                type: 'upi_qr',
                name: 'Astra Exam AI',
                usage: 'single_use',
                fixed_amount: true,
                payment_amount: amountPaise,
                description: `${plan.name} - Astra Exam AI`,
                ...(rzpCustomerId ? { customer_id: rzpCustomerId } : {}),
                close_by: Math.floor(Date.now() / 1000) + 900,
                notes: {
                    uid: customerId,
                    plan_id: plan.id,
                    customer_name: cleanName,
                    ...(cleanEmail ? { customer_email: cleanEmail } : {}),
                    ...(cleanDigits ? { customer_phone: cleanDigits } : {}),
                    ...(subject ? { subject: String(subject) } : {}),
                },
            }),
        });
        const qrData = await rzpRes.json().catch(() => ({}));
        if (!rzpRes.ok || !qrData?.id) {
            return res.status(rzpRes.status || 500).json({
                error: qrData?.error?.description || 'Failed to create Razorpay QR code',
            });
        }
        await (0, payment_ledger_1.createOrderRecord)({
            orderId: qrData.id,
            uid: customerId,
            planId: plan.id,
            planName: plan.name,
            periodDays,
            expectedAmount: finalAmountRupees,
            currency: 'INR',
            subject,
            couponCode: appliedCouponCode,
        });
        return res.json({
            qr_id: qrData.id,
            image_url: qrData.image_url,
            amount: amountPaise,
            amount_rupees: finalAmountRupees,
            currency: 'INR',
            close_by: qrData.close_by,
            plan_name: plan.name,
        });
    }
    catch (error) {
        console.error('[Razorpay QR] Create error:', error?.message || error);
        return res.status(500).json({ error: error?.message || 'Failed to create Razorpay QR' });
    }
};
exports.razorpayCreateQrHandler = razorpayCreateQrHandler;
const razorpayQrStatusHandler = async (req, res) => {
    try {
        const keyId = process.env.RAZORPAY_KEY_ID || '';
        const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
        const { qrId } = req.params;
        if (!keyId || !keySecret || !qrId) {
            return res.status(400).json({ paid: false, error: 'Missing Razorpay config or qrId' });
        }
        const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const payRes = await fetch(`https://api.razorpay.com/v1/payments/qr_codes/${encodeURIComponent(qrId)}/payments`, {
            headers: { Authorization: `Basic ${basicAuth}` },
        });
        const payData = await payRes.json().catch(() => ({}));
        const items = Array.isArray(payData?.items) ? payData.items : [];
        const captured = items.find((p) => p?.status === 'captured' || p?.status === 'authorized');
        if (!captured) {
            return res.json({ paid: false });
        }
        const persistedOrder = await (0, payment_ledger_1.getOrderRecord)(String(qrId));
        const authoritativeUid = persistedOrder?.uid || req.authUid || captured?.notes?.uid;
        if (authoritativeUid) {
            const fallbackResolved = resolvePlanAndPeriod(persistedOrder?.planId || captured?.notes?.plan_id, persistedOrder?.expectedAmount || Number(captured.amount || 0) / 100);
            const claim = await (0, payment_ledger_1.claimOrderForGrant)({
                orderId: String(qrId),
                paidAmount: persistedOrder?.expectedAmount ?? fallbackResolved.plan.price,
                currency: 'INR',
                fallbackUid: String(authoritativeUid),
                fallbackPlanId: fallbackResolved.plan.id,
                fallbackPlanName: fallbackResolved.plan.name,
                fallbackPeriodDays: fallbackResolved.periodDays,
                fallbackSubject: persistedOrder?.subject || captured?.notes?.subject,
            });
            if (claim.claimed && claim.order && !claim.alreadyProcessed) {
                await (0, firebase_admin_1.recordBackendSubscription)({
                    uid: claim.order.uid,
                    orderId: claim.order.orderId,
                    amount: claim.order.verifiedAmount ?? claim.order.expectedAmount,
                    currency: 'INR',
                    customerEmail: captured?.email || req.authEmail || '',
                    customerPhone: captured?.contact || '',
                    periodDays: claim.order.periodDays,
                    planId: claim.order.planId,
                    planName: claim.order.planName,
                    subject: claim.order.subject,
                });
                if (claim.order.planId === 'ai_test' || Number(claim.order.expectedAmount) === 9) {
                    (0, ai_tests_1.addPaidAiCredit)(claim.order.uid, 1);
                }
                (0, analytics_1.recordServerAnalyticsEvent)({
                    event: 'payment_success',
                    visitorId: claim.order.uid,
                    uid: claim.order.uid,
                    planId: claim.order.planId,
                    amount: claim.order.verifiedAmount ?? claim.order.expectedAmount,
                });
                (0, referrals_1.markReferralConverted)(claim.order.uid);
            }
        }
        return res.json({
            paid: true,
            payment_id: captured.id,
            qr_id: qrId,
        });
    }
    catch (error) {
        console.error('[Razorpay QR] Status error:', error?.message || error);
        return res.status(500).json({ paid: false, error: error?.message || 'Failed to check QR status' });
    }
};
exports.razorpayQrStatusHandler = razorpayQrStatusHandler;
router.post('/razorpay/create-order', auth_1.optionalAuth, exports.razorpayCreateOrderHandler);
router.post('/razorpay/verify-payment', auth_1.optionalAuth, exports.razorpayVerifyPaymentHandler);
router.post('/razorpay/create-qr', auth_1.optionalAuth, exports.razorpayCreateQrHandler);
router.get('/razorpay/qr-status/:qrId', auth_1.optionalAuth, exports.razorpayQrStatusHandler);
exports.default = router;
//# sourceMappingURL=payment.js.map