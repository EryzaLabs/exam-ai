import crypto from 'crypto';
import Razorpay from 'razorpay';

export interface GatewayOrderResult {
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
  status: string;
  notes?: Record<string, string>;
}

export interface GatewayPaymentResult {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string; // 'created' | 'authorized' | 'captured' | 'refunded' | 'failed'
  email?: string;
  contact?: string;
  notes?: Record<string, string>;
}

export interface GatewayRefundResult {
  id: string;
  payment_id: string;
  amount: number;
  currency: string;
  status: string; // 'pending' | 'processed' | 'failed'
}

export interface BookPaymentGateway {
  readonly isTestMode: boolean;
  readonly publicKeyId: string;
  createOrder(params: {
    amountPaise: number;
    currency: 'INR';
    receipt: string;
    notes: Record<string, string>;
  }): Promise<GatewayOrderResult>;
  fetchOrder(orderId: string): Promise<GatewayOrderResult>;
  fetchPayment(paymentId: string): Promise<GatewayPaymentResult>;
  fetchOrderPayments(orderId: string): Promise<GatewayPaymentResult[]>;
  createRefund(params: {
    paymentId: string;
    amountPaise: number;
    notes?: Record<string, string>;
  }): Promise<GatewayRefundResult>;
  fetchRefund(paymentId: string, refundId: string): Promise<GatewayRefundResult>;
  verifyCheckoutSignature(params: {
    orderId: string;
    paymentId: string;
    signature: string;
  }): boolean;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
}

let gatewayOverride: BookPaymentGateway | null = null;

export function setBookGatewayForTesting(gw: BookPaymentGateway | null) {
  gatewayOverride = gw;
}

function getRazorpayCredentials(): { keyId: string; keySecret: string; webhookSecret: string; isTestMode: boolean } {
  const keyId = process.env.RAZORPAY_KEY_ID || process.env.RAZORPAY_TEST_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || process.env.RAZORPAY_TEST_KEY_SECRET || '';
  const webhookSecret =
    process.env.BOOK_RAZORPAY_WEBHOOK_SECRET ||
    process.env.RAZORPAY_WEBHOOK_SECRET ||
    keySecret;

  return {
    keyId,
    keySecret,
    webhookSecret,
    isTestMode: keyId.startsWith('rzp_test_'),
  };
}

export function getBookGateway(): BookPaymentGateway {
  if (gatewayOverride) return gatewayOverride;

  const { keyId, keySecret, webhookSecret, isTestMode } = getRazorpayCredentials();
  if (!keyId || !keySecret) {
    throw new Error('Razorpay test credentials (RAZORPAY_TEST_KEY_ID / RAZORPAY_TEST_KEY_SECRET) are not configured.');
  }

  const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });

  return {
    isTestMode,
    publicKeyId: keyId,

    async createOrder({ amountPaise, currency, receipt, notes }) {
      const ord: any = await rzp.orders.create({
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
      const ord: any = await rzp.orders.fetch(orderId);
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
      const pay: any = await rzp.payments.fetch(paymentId);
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
      const res: any = await rzp.orders.fetchPayments(orderId);
      const items: any[] = Array.isArray(res?.items) ? res.items : [];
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
      const rf: any = await rzp.payments.refund(paymentId, {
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
      const rf: any = await (rzp.payments as any).fetchRefund(paymentId, refundId);
      return {
        id: String(rf.id),
        payment_id: String(rf.payment_id || paymentId),
        amount: Number(rf.amount),
        currency: String(rf.currency || 'INR'),
        status: String(rf.status || 'pending'),
      };
    },

    verifyCheckoutSignature({ orderId, paymentId, signature }) {
      if (!orderId || !paymentId || !signature) return false;
      const expected = crypto
        .createHmac('sha256', keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');
      const a = Buffer.from(signature, 'utf8');
      const b = Buffer.from(expected, 'utf8');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    },

    verifyWebhookSignature(rawBody, signature) {
      if (!rawBody || !signature || !webhookSecret) return false;
      const expected = crypto
        .createHmac('sha256', webhookSecret)
        .update(rawBody)
        .digest('hex');
      const a = Buffer.from(signature, 'utf8');
      const b = Buffer.from(expected, 'utf8');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    },
  };
}
