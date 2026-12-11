"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setBookGatewayForTesting = setBookGatewayForTesting;
exports.getBookGateway = getBookGateway;
const crypto_1 = __importDefault(require("crypto"));
const razorpay_1 = __importDefault(require("razorpay"));
let gatewayOverride = null;
function setBookGatewayForTesting(gw) {
    gatewayOverride = gw;
}
function getRazorpayCredentials() {
    const keyId = process.env.RAZORPAY_KEY_ID || process.env.RAZORPAY_TEST_KEY_ID || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET || process.env.RAZORPAY_TEST_KEY_SECRET || '';
    const webhookSecret = process.env.BOOK_RAZORPAY_WEBHOOK_SECRET ||
        process.env.RAZORPAY_WEBHOOK_SECRET ||
        keySecret;
    return {
        keyId,
        keySecret,
        webhookSecret,
        isTestMode: keyId.startsWith('rzp_test_'),
    };
}
function getBookGateway() {
    if (gatewayOverride)
        return gatewayOverride;
    const { keyId, keySecret, webhookSecret, isTestMode } = getRazorpayCredentials();
    if (!keyId || !keySecret) {
        throw new Error('Razorpay test credentials (RAZORPAY_TEST_KEY_ID / RAZORPAY_TEST_KEY_SECRET) are not configured.');
    }
    const rzp = new razorpay_1.default({ key_id: keyId, key_secret: keySecret });
    return {
        isTestMode,
        publicKeyId: keyId,
        async createOrder({ amountPaise, currency, receipt, notes }) {
            const ord = await rzp.orders.create({
                amount: Math.trunc(amountPaise),
                currency,
                receipt: receipt.slice(0, 40),
                notes,
            });
            return {
                id: String(ord.id),
                amount: Number(ord.amount),
                currency: String(ord.currency || 'INR'),
                receipt: ord.receipt,
                status: String(ord.status || 'created'),
                notes: ord.notes || {},
            };
        },
        async fetchOrder(orderId) {
            const ord = await rzp.orders.fetch(orderId);
            return {
                id: String(ord.id),
                amount: Number(ord.amount),
                currency: String(ord.currency || 'INR'),
                receipt: ord.receipt,
                status: String(ord.status || 'created'),
                notes: ord.notes || {},
            };
        },
        async fetchPayment(paymentId) {
            const pay = await rzp.payments.fetch(paymentId);
            return {
                id: String(pay.id),
                order_id: String(pay.order_id || ''),
                amount: Number(pay.amount),
                currency: String(pay.currency || 'INR'),
                status: String(pay.status || ''),
                email: pay.email,
                contact: pay.contact,
                notes: pay.notes || {},
            };
        },
        async fetchOrderPayments(orderId) {
            const res = await rzp.orders.fetchPayments(orderId);
            const items = Array.isArray(res?.items) ? res.items : [];
            return items.map((pay) => ({
                id: String(pay.id),
                order_id: String(pay.order_id || orderId),
                amount: Number(pay.amount),
                currency: String(pay.currency || 'INR'),
                status: String(pay.status || ''),
                email: pay.email,
                contact: pay.contact,
                notes: pay.notes || {},
            }));
        },
        async createRefund({ paymentId, amountPaise, notes }) {
            const rf = await rzp.payments.refund(paymentId, {
                amount: Math.trunc(amountPaise),
                notes,
            });
            return {
                id: String(rf.id),
                payment_id: String(rf.payment_id || paymentId),
                amount: Number(rf.amount),
                currency: String(rf.currency || 'INR'),
                status: String(rf.status || 'pending'),
            };
        },
        async fetchRefund(paymentId, refundId) {
            const rf = await rzp.payments.fetchRefund(paymentId, refundId);
            return {
                id: String(rf.id),
                payment_id: String(rf.payment_id || paymentId),
                amount: Number(rf.amount),
                currency: String(rf.currency || 'INR'),
                status: String(rf.status || 'pending'),
            };
        },
        verifyCheckoutSignature({ orderId, paymentId, signature }) {
            if (!orderId || !paymentId || !signature)
                return false;
            const expected = crypto_1.default
                .createHmac('sha256', keySecret)
                .update(`${orderId}|${paymentId}`)
                .digest('hex');
            const a = Buffer.from(signature, 'utf8');
            const b = Buffer.from(expected, 'utf8');
            return a.length === b.length && crypto_1.default.timingSafeEqual(a, b);
        },
        verifyWebhookSignature(rawBody, signature) {
            if (!rawBody || !signature || !webhookSecret)
                return false;
            const expected = crypto_1.default
                .createHmac('sha256', webhookSecret)
                .update(rawBody)
                .digest('hex');
            const a = Buffer.from(signature, 'utf8');
            const b = Buffer.from(expected, 'utf8');
            return a.length === b.length && crypto_1.default.timingSafeEqual(a, b);
        },
    };
}
//# sourceMappingURL=book-gateway.js.map