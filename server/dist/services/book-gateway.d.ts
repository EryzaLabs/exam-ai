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
    status: string;
    email?: string;
    contact?: string;
    notes?: Record<string, string>;
}
export interface GatewayRefundResult {
    id: string;
    payment_id: string;
    amount: number;
    currency: string;
    status: string;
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
export declare function setBookGatewayForTesting(gw: BookPaymentGateway | null): void;
export declare function getBookGateway(): BookPaymentGateway;
//# sourceMappingURL=book-gateway.d.ts.map