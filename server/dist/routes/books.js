"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runBookPreorderReconciliationJob = runBookPreorderReconciliationJob;
const crypto_1 = __importDefault(require("crypto"));
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const book_preorder_store_1 = require("../services/book-preorder-store");
const book_gateway_1 = require("../services/book-gateway");
const book_mailer_1 = require("../services/book-mailer");
const digital_books_store_1 = require("../services/digital-books-store");
const cms_store_1 = require("../services/cms-store");
const router = (0, express_1.Router)();
function getActor(req) {
    return {
        uid: req.authUid || 'admin',
        email: req.authEmail || null,
    };
}
function getEditionTargetsMet(state, sku) {
    const counts = (0, book_preorder_store_1.computeCampaignCounts)(state);
    const c = state.campaign;
    if (c.thresholdScope === 'combined') {
        return {
            reservationTargetMet: counts.combined.paidReservations >= c.reservationTarget,
            fullyPaidTargetMet: counts.combined.fullyPaidCopies >= c.fullyPaidTarget,
            counts: counts.combined,
        };
    }
    const edCounts = counts[sku] || {
        paidReservations: 0,
        fullyPaidCopies: 0,
    };
    return {
        reservationTargetMet: edCounts.paidReservations >= c.reservationTarget,
        fullyPaidTargetMet: edCounts.fullyPaidCopies >= c.fullyPaidTarget,
        counts: edCounts,
    };
}
async function queueRefundForPayment(state, payment, reservation, reason) {
    if (!payment.gatewayPaymentId)
        return null;
    if (payment.status === 'refunded')
        return null;
    // Deduplicate: do not create a second refund for the same captured payment if one is initiated/processed
    const existing = Object.values(state.refunds).find((r) => r.paymentId === payment.id &&
        (r.status === 'initiated' || r.status === 'processed'));
    if (existing)
        return existing;
    const existingRefundedTotal = Object.values(state.refunds)
        .filter((r) => r.paymentId === payment.id && r.status === 'processed')
        .reduce((sum, r) => sum + r.amountPaise, 0);
    const refundablePaise = Math.max(0, payment.amountPaise - existingRefundedTotal);
    if (refundablePaise <= 0)
        return null;
    const now = new Date().toISOString();
    const refundId = `brf_${Date.now()}_${crypto_1.default.randomBytes(3).toString('hex')}`;
    const refundRec = {
        id: refundId,
        reservationId: reservation.id,
        paymentId: payment.id,
        gatewayPaymentId: payment.gatewayPaymentId,
        gatewayRefundId: null,
        amountPaise: refundablePaise,
        reason,
        status: 'initiated',
        attempts: 1,
        lastError: null,
        processedAt: null,
        createdAt: now,
        updatedAt: now,
    };
    payment.status = 'refund_pending';
    payment.updatedAt = now;
    state.refunds[refundId] = refundRec;
    try {
        const gw = (0, book_gateway_1.getBookGateway)();
        const gwRes = await gw.createRefund({
            paymentId: payment.gatewayPaymentId,
            amountPaise: refundablePaise,
            notes: {
                reservationId: reservation.id,
                paymentId: payment.id,
                reason,
            },
        });
        refundRec.gatewayRefundId = gwRes.id;
        refundRec.updatedAt = new Date().toISOString();
        if (gwRes.status === 'processed') {
            refundRec.status = 'processed';
            refundRec.processedAt = refundRec.updatedAt;
            payment.status = 'refunded';
            payment.updatedAt = refundRec.updatedAt;
        }
        else if (gwRes.status === 'failed') {
            refundRec.status = 'needs_review';
            refundRec.lastError = 'Gateway returned failed status';
        }
    }
    catch (err) {
        refundRec.status = 'needs_review';
        refundRec.lastError = err?.message || 'Gateway refund request failed';
        refundRec.updatedAt = new Date().toISOString();
    }
    await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_refunds', refundRec.id, refundRec);
    await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_payments', payment.id, payment);
    return refundRec;
}
function updateReservationRefundStatus(state, reservation) {
    const capturedPayments = Object.values(state.payments).filter((p) => p.reservationId === reservation.id &&
        (p.status === 'captured' || p.status === 'refund_pending' || p.status === 'refunded'));
    if (capturedPayments.length === 0)
        return;
    const relRefunds = Object.values(state.refunds).filter((r) => r.reservationId === reservation.id);
    const allRefunded = capturedPayments.every((p) => p.status === 'refunded') &&
        relRefunds.length > 0 &&
        relRefunds.every((r) => r.status === 'processed');
    const anyNeedsReview = relRefunds.some((r) => r.status === 'needs_review' || r.status === 'failed');
    if (allRefunded) {
        reservation.status = 'refunded';
    }
    else if (anyNeedsReview) {
        reservation.status = 'refund_needs_review';
    }
    else {
        reservation.status = 'refund_initiated';
    }
    reservation.updatedAt = new Date().toISOString();
}
async function triggerFullRefundForReservation(state, reservation, reason) {
    const payments = Object.values(state.payments).filter((p) => p.reservationId === reservation.id && (p.status === 'captured' || p.status === 'refund_pending'));
    if (payments.length === 0) {
        reservation.status = 'cancelled_by_customer';
        reservation.updatedAt = new Date().toISOString();
        return;
    }
    for (const p of payments) {
        await queueRefundForPayment(state, p, reservation, reason);
    }
    updateReservationRefundStatus(state, reservation);
    const edition = state.editions[reservation.sku];
    const emailType = reservation.status === 'refunded' ? 'refunded' : 'refund_initiated';
    await (0, book_mailer_1.queueBookEmail)(state, {
        eventType: emailType,
        reservation,
        edition,
        campaign: state.campaign,
        extra: {
            refundAmountPaise: reservation.totalPaidPaise,
        },
    });
    await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_reservations', reservation.id, reservation);
}
async function evaluateCampaignProgressions(state) {
    const now = new Date().toISOString();
    const skus = [
        'ASTRA-PRINCIPAL-EN',
        'ASTRA-PRINCIPAL-HI',
    ];
    for (const sku of skus) {
        const edition = state.editions[sku];
        if (!edition)
            continue;
        const { reservationTargetMet, fullyPaidTargetMet } = getEditionTargetsMet(state, sku);
        if (edition.status === 'open_for_reservations' && reservationTargetMet) {
            edition.status = 'balance_collection_open';
            edition.updatedAt = now;
            await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_editions', sku, edition);
            // Move all confirmed reservations for this SKU to balance_due and notify buyers
            for (const r of Object.values(state.reservations)) {
                if (r.sku === sku && r.status === 'reservation_confirmed') {
                    r.status = 'balance_due';
                    r.updatedAt = now;
                    await (0, book_mailer_1.queueBookEmail)(state, {
                        eventType: 'balance_due',
                        reservation: r,
                        edition,
                        campaign: state.campaign,
                    });
                    await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_reservations', r.id, r);
                }
            }
        }
        if (edition.status === 'balance_collection_open' && fullyPaidTargetMet) {
            edition.status = 'awaiting_print_decision';
            edition.updatedAt = now;
            await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_editions', sku, edition);
        }
    }
    // Sync overall campaign status summary
    const enSt = state.editions['ASTRA-PRINCIPAL-EN']?.status;
    const hiSt = state.editions['ASTRA-PRINCIPAL-HI']?.status;
    if (enSt === 'balance_collection_open' || hiSt === 'balance_collection_open') {
        if (state.campaign.status === 'open_for_reservations') {
            state.campaign.status = 'balance_collection_open';
            state.campaign.updatedAt = now;
        }
    }
}
async function applyCapturedPayment(params) {
    const initial = (0, book_preorder_store_1.loadBookStore)();
    const paymentLookup = Object.values(initial.payments).find((p) => p.gatewayOrderId === params.gatewayOrderId);
    if (!paymentLookup) {
        return { ok: false, error: 'Payment order not found in book preorder registry' };
    }
    return (0, book_preorder_store_1.withBookLock)(`res:${paymentLookup.reservationId}`, async () => {
        const state = (0, book_preorder_store_1.loadBookStore)();
        const payment = state.payments[paymentLookup.id];
        const reservation = state.reservations[payment.reservationId];
        if (!payment || !reservation) {
            return { ok: false, error: 'Reservation or payment missing' };
        }
        const edition = state.editions[reservation.sku];
        // Validate exact amount & currency
        if (params.currency.toUpperCase() !== 'INR' ||
            Math.trunc(params.capturedAmountPaise) !== payment.amountPaise) {
            return {
                ok: false,
                error: `Amount/currency mismatch (expected ${payment.amountPaise} INR, got ${params.capturedAmountPaise} ${params.currency})`,
            };
        }
        // Idempotent check for repeated /verify or webhook calls
        if (payment.status === 'captured' || payment.status === 'refund_pending' || payment.status === 'refunded') {
            return { ok: true, duplicate: true, reservation };
        }
        const now = new Date().toISOString();
        payment.gatewayPaymentId = params.gatewayPaymentId;
        payment.capturedAt = now;
        payment.updatedAt = now;
        // Check eligibility: duplicate stage capture, cancelled reservation, or closed/cancelled edition
        const alreadyCapturedSameStage = Object.values(state.payments).some((p) => p.id !== payment.id &&
            p.reservationId === reservation.id &&
            p.stage === payment.stage &&
            (p.status === 'captured' || p.status === 'refund_pending' || p.status === 'refunded'));
        const terminalCancelledStatuses = new Set([
            'cancelled_by_customer',
            'expired_unpaid_balance',
            'refund_initiated',
            'refunded',
            'refund_needs_review',
        ]);
        const editionClosed = edition.status === 'cancelled_refunding' || edition.status === 'closed_unsuccessful';
        const deadlinePassed = payment.stage === 'deposit' &&
            state.campaign.reservationDeadlineIst &&
            Date.now() > Date.parse(state.campaign.reservationDeadlineIst);
        const balanceDeadlinePassed = payment.stage === 'balance' &&
            state.campaign.balanceDeadlineIst &&
            Date.now() > Date.parse(state.campaign.balanceDeadlineIst);
        if (alreadyCapturedSameStage ||
            terminalCancelledStatuses.has(reservation.status) ||
            editionClosed ||
            deadlinePassed ||
            balanceDeadlinePassed) {
            const reason = alreadyCapturedSameStage
                ? 'duplicate_stage_capture'
                : editionClosed
                    ? 'campaign_closed_or_cancelled'
                    : deadlinePassed || balanceDeadlinePassed
                        ? 'late_capture_after_deadline'
                        : 'ineligible_reservation_state';
            payment.status = 'captured';
            payment.ineligibleReason = reason;
            state.payments[payment.id] = payment;
            await queueRefundForPayment(state, payment, reservation, reason);
            (0, book_preorder_store_1.saveBookStore)(state);
            await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_payments', payment.id, payment);
            return { ok: true, refundedIneligible: true, reservation };
        }
        // Valid capture!
        payment.status = 'captured';
        state.payments[payment.id] = payment;
        if (payment.stage === 'deposit') {
            reservation.depositPaidPaise += payment.amountPaise;
            reservation.totalPaidPaise += payment.amountPaise;
            reservation.status =
                edition.status === 'balance_collection_open' || edition.status === 'awaiting_print_decision'
                    ? 'balance_due'
                    : 'reservation_confirmed';
            await (0, book_mailer_1.queueBookEmail)(state, {
                eventType: 'reservation_confirmed',
                reservation,
                edition,
                campaign: state.campaign,
            });
        }
        else {
            reservation.balancePaidPaise += payment.amountPaise;
            reservation.totalPaidPaise += payment.amountPaise;
            reservation.status = 'fully_paid_awaiting_print';
            await (0, book_mailer_1.queueBookEmail)(state, {
                eventType: 'fully_paid_awaiting_print',
                reservation,
                edition,
                campaign: state.campaign,
            });
        }
        reservation.updatedAt = now;
        state.reservations[reservation.id] = reservation;
        await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_payments', payment.id, payment);
        await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_reservations', reservation.id, reservation);
        await evaluateCampaignProgressions(state);
        (0, book_preorder_store_1.saveBookStore)(state);
        return { ok: true, reservation };
    });
}
async function runBookPreorderReconciliationJob() {
    return (0, book_preorder_store_1.withBookLock)('campaign:reconcile', async () => {
        const state = (0, book_preorder_store_1.loadBookStore)();
        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const evaluatedDeadlines = [];
        let retriedRefunds = 0;
        // 1. Check reservation deadline missed
        const resDeadlineMs = state.campaign.reservationDeadlineIst
            ? Date.parse(state.campaign.reservationDeadlineIst)
            : NaN;
        if (!Number.isNaN(resDeadlineMs) && nowMs > resDeadlineMs) {
            for (const sku of ['ASTRA-PRINCIPAL-EN', 'ASTRA-PRINCIPAL-HI']) {
                const ed = state.editions[sku];
                if (ed && ed.status === 'open_for_reservations') {
                    const { reservationTargetMet } = getEditionTargetsMet(state, sku);
                    if (!reservationTargetMet) {
                        ed.status = 'closed_unsuccessful';
                        ed.updatedAt = nowIso;
                        evaluatedDeadlines.push(`${sku}:reservation_target_missed`);
                        for (const r of Object.values(state.reservations)) {
                            if (r.sku === sku && (r.status === 'reservation_confirmed' || r.status === 'awaiting_payment')) {
                                if (r.status === 'awaiting_payment') {
                                    r.status = 'cancelled_by_customer';
                                    r.updatedAt = nowIso;
                                }
                                else {
                                    await triggerFullRefundForReservation(state, r, 'reservation_target_missed');
                                }
                            }
                        }
                    }
                }
            }
        }
        // 2. Check balance deadline missed
        const balDeadlineMs = state.campaign.balanceDeadlineIst
            ? Date.parse(state.campaign.balanceDeadlineIst)
            : NaN;
        if (!Number.isNaN(balDeadlineMs) && nowMs > balDeadlineMs) {
            for (const sku of ['ASTRA-PRINCIPAL-EN', 'ASTRA-PRINCIPAL-HI']) {
                const ed = state.editions[sku];
                if (ed && (ed.status === 'balance_collection_open' || ed.status === 'awaiting_print_decision')) {
                    const { fullyPaidTargetMet } = getEditionTargetsMet(state, sku);
                    if (!fullyPaidTargetMet) {
                        ed.status = 'closed_unsuccessful';
                        ed.updatedAt = nowIso;
                        evaluatedDeadlines.push(`${sku}:fully_paid_target_missed`);
                        for (const r of Object.values(state.reservations)) {
                            if (r.sku === sku &&
                                ['reservation_confirmed', 'balance_due', 'fully_paid_awaiting_print'].includes(r.status)) {
                                await triggerFullRefundForReservation(state, r, 'fully_paid_target_missed');
                            }
                        }
                    }
                    else {
                        // Expire individual unpaid balances while keeping fully paid copies
                        for (const r of Object.values(state.reservations)) {
                            if (r.sku === sku && (r.status === 'reservation_confirmed' || r.status === 'balance_due')) {
                                r.status = 'expired_unpaid_balance';
                                await triggerFullRefundForReservation(state, r, 'unpaid_balance_expired');
                                evaluatedDeadlines.push(`${r.id}:unpaid_balance_expired`);
                            }
                        }
                    }
                }
            }
        }
        // 3. Reconcile initiated/pending refunds with gateway
        try {
            const gw = (0, book_gateway_1.getBookGateway)();
            for (const rf of Object.values(state.refunds)) {
                if (rf.status === 'initiated' && rf.gatewayRefundId) {
                    try {
                        const gwRf = await gw.fetchRefund(rf.gatewayPaymentId, rf.gatewayRefundId);
                        if (gwRf.status === 'processed') {
                            rf.status = 'processed';
                            rf.processedAt = new Date().toISOString();
                            rf.updatedAt = rf.processedAt;
                            const pay = state.payments[rf.paymentId];
                            if (pay) {
                                pay.status = 'refunded';
                                pay.updatedAt = rf.processedAt;
                            }
                            const res = state.reservations[rf.reservationId];
                            if (res) {
                                updateReservationRefundStatus(state, res);
                                if (res.status === 'refunded') {
                                    await (0, book_mailer_1.queueBookEmail)(state, {
                                        eventType: 'refunded',
                                        reservation: res,
                                        edition: state.editions[res.sku],
                                        campaign: state.campaign,
                                        extra: { refundAmountPaise: rf.amountPaise, refundId: rf.gatewayRefundId },
                                    });
                                }
                            }
                            retriedRefunds++;
                        }
                        else if (gwRf.status === 'failed') {
                            rf.status = 'needs_review';
                            rf.lastError = 'Gateway refund failed';
                            rf.updatedAt = new Date().toISOString();
                            const res = state.reservations[rf.reservationId];
                            if (res)
                                updateReservationRefundStatus(state, res);
                        }
                    }
                    catch { }
                }
            }
        }
        catch { }
        (0, book_preorder_store_1.saveBookStore)(state);
        return { evaluatedDeadlines, retriedRefunds };
    });
}
// ==========================================
// 1. PUBLIC STOREFRONT ROUTES
// ==========================================
router.get('/catalog', (_req, res) => {
    const state = (0, book_preorder_store_1.loadBookStore)();
    const counts = (0, book_preorder_store_1.computeCampaignCounts)(state);
    const checkoutCheck = (0, book_preorder_store_1.isCheckoutAllowedForCampaign)(state.campaign);
    const editions = Object.values(state.editions).map((ed) => {
        const edCounts = state.campaign.thresholdScope === 'combined'
            ? counts.combined
            : counts[ed.sku];
        return {
            sku: ed.sku,
            slug: ed.slug,
            editionCode: ed.editionCode,
            titleEn: ed.titleEn,
            titleHi: ed.titleHi,
            subtitleEn: ed.subtitleEn,
            subtitleHi: ed.subtitleHi,
            editionLabelEn: ed.editionLabelEn,
            editionLabelHi: ed.editionLabelHi,
            status: ed.status,
            coverImagePath: ed.coverImagePath,
            samplePdfUrl: ed.samplePdfUrl || null,
            pageCount: ed.pageCount || null,
            deliveryEstimate: ed.deliveryEstimate || null,
            counts: {
                paidReservations: edCounts.paidReservations,
                fullyPaidCopies: edCounts.fullyPaidCopies,
            },
        };
    });
    res.json({
        campaign: {
            id: state.campaign.id,
            version: state.campaign.version,
            status: state.campaign.status,
            previewMode: state.campaign.previewMode,
            sandboxMode: state.campaign.sandboxMode,
            livePaymentsEnabled: state.campaign.livePaymentsEnabled,
            thresholdScope: state.campaign.thresholdScope,
            scopeApproved: state.campaign.scopeApproved,
            termsApproved: state.campaign.termsApproved,
            bookPricePaise: state.campaign.bookPricePaise,
            depositPaise: state.campaign.depositPaise,
            balancePaise: state.campaign.balancePaise,
            reservationTarget: state.campaign.reservationTarget,
            fullyPaidTarget: state.campaign.fullyPaidTarget,
            reservationDeadlineIst: state.campaign.reservationDeadlineIst,
            balanceDeadlineIst: state.campaign.balanceDeadlineIst,
            cancellationCutoffIst: state.campaign.cancellationCutoffIst,
            shippingCoverage: state.campaign.shippingCoverage,
            shippingMode: state.campaign.shippingMode,
            shippingFlatPaise: state.campaign.shippingFlatPaise,
            shippingPinRules: state.campaign.shippingPinRules,
            refundInitiationWindow: state.campaign.refundInitiationWindow,
            processorArrivalGuidance: state.campaign.processorArrivalGuidance,
            contactEmail: state.campaign.contactEmail,
            contactPhone: state.campaign.contactPhone,
        },
        checkoutAllowed: checkoutCheck.allowed,
        checkoutBlockedReason: checkoutCheck.reason || null,
        unconfirmedTerms: checkoutCheck.unconfirmedTerms,
        editions,
    });
});
const DEC_20_ELIGIBLE_PIN_PREFIXES = ['110', '201', '122', '121', '226', '208', '211', '282', '250', '400', '560'];
router.get('/shipping-quote', (req, res) => {
    const state = (0, book_preorder_store_1.loadBookStore)();
    const pinCode = String(req.query.pinCode || '').trim();
    const shippingPaise = (0, book_preorder_store_1.calculateShippingPaise)(state.campaign, pinCode);
    const eligibleForDec20Delivery = /^\d{6}$/.test(pinCode) &&
        DEC_20_ELIGIBLE_PIN_PREFIXES.some((prefix) => pinCode.startsWith(prefix));
    res.json({
        pinCode,
        shippingPaise,
        shippingCoverage: state.campaign.shippingCoverage,
        shippingMode: state.campaign.shippingMode,
        eligibleForDec20Delivery,
    });
});
// ==========================================
// 2. CHECKOUT, WEBHOOK & ORDER STATUS ROUTES
// ==========================================
const BOOK_ONE_RUPEE_COUPONS = new Set(['BOOK1', 'RUPEE1', 'TEST1RS', 'ATROCIOUS1']);
const BOOK_FREE_COUPONS = new Set(['BOOKFREE', 'ASTRAFREE']);
function resolveBookCouponPaise(rawCode) {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean)
        return { valid: true };
    if (BOOK_FREE_COUPONS.has(clean)) {
        return { valid: true, code: clean, fixedPaise: 0, isFree: true };
    }
    if (BOOK_ONE_RUPEE_COUPONS.has(clean)) {
        return { valid: true, code: clean, fixedPaise: 100, isFree: false };
    }
    return { valid: false, error: 'Invalid or expired book coupon code.' };
}
router.post('/validate-coupon', (req, res) => {
    const result = resolveBookCouponPaise(req.body?.couponCode);
    if (!result.valid || !result.code) {
        return res.status(400).json({ valid: false, error: result.error || 'Invalid coupon code.' });
    }
    return res.json({
        valid: true,
        code: result.code,
        finalAmountPaise: result.fixedPaise,
        isFree: Boolean(result.isFree),
        description: result.isFree
            ? '100% OFF • Free Test Reservation (₹0)'
            : 'Live Test Coupon • Pay ₹1',
    });
});
router.post('/reservations', auth_1.optionalAuth, async (req, res) => {
    try {
        const body = req.body || {};
        // Support both cart array `items: [{ sku, quantity }]` and single-edition `{ sku, quantity }`
        const rawItems = Array.isArray(body.items) && body.items.length > 0
            ? body.items
            : [{ sku: String(body.sku || '').trim(), quantity: Number(body.quantity ?? 1) }];
        const mergedMap = new Map();
        for (const entry of rawItems) {
            const s = String(entry?.sku || '').trim();
            if (s !== 'ASTRA-PRINCIPAL-EN' && s !== 'ASTRA-PRINCIPAL-HI') {
                return res.status(400).json({ error: `Invalid edition SKU: ${s}` });
            }
            const qty = Math.trunc(Number(entry?.quantity ?? 0));
            if (!Number.isFinite(qty) || qty < 1 || qty > 20) {
                return res.status(400).json({ error: 'Quantity per edition must be between 1 and 20.' });
            }
            mergedMap.set(s, (mergedMap.get(s) || 0) + qty);
        }
        const totalCopies = Array.from(mergedMap.values()).reduce((sum, q) => sum + q, 0);
        if (totalCopies < 1 || totalCopies > 20) {
            return res.status(400).json({ error: 'Total copies per order must be between 1 and 20.' });
        }
        const primarySku = Array.from(mergedMap.keys())[0];
        if (body.termsAccepted !== true) {
            return res.status(400).json({ error: 'You must acknowledge the preorder terms before checkout.' });
        }
        const testUid = process.env.NODE_ENV === 'test' ? String(req.headers['x-test-uid'] || '').trim() : '';
        const testEmail = process.env.NODE_ENV === 'test' ? String(req.headers['x-test-email'] || '').trim().toLowerCase() : '';
        const effectiveUid = req.authUid || testUid;
        const effectiveEmail = (req.authEmail || testEmail || '').trim().toLowerCase();
        if (!effectiveUid || !effectiveEmail || !effectiveEmail.includes('@')) {
            return res.status(401).json({ error: 'Please sign in to your Astra account before placing a preorder.' });
        }
        const email = effectiveEmail;
        const emailVerified = true;
        const buyerName = String(body.buyerName || '').trim();
        const phone = String(body.phone || '').trim();
        const shippingAddress = body.shippingAddress || {};
        const pinCode = String(shippingAddress.pinCode || body.pinCode || '').trim();
        if (!buyerName || !phone || !shippingAddress.line1 || !shippingAddress.city || !shippingAddress.state || !/^\d{6}$/.test(pinCode)) {
            return res.status(400).json({ error: 'Complete name, phone, address, and 6-digit PIN code are required.' });
        }
        return await (0, book_preorder_store_1.withBookLock)(`create:${primarySku}:${email}`, async () => {
            const state = (0, book_preorder_store_1.loadBookStore)();
            const checkoutCheck = (0, book_preorder_store_1.isCheckoutAllowedForCampaign)(state.campaign);
            if (!checkoutCheck.allowed) {
                return res.status(403).json({
                    error: checkoutCheck.reason || 'Preorder checkout is currently disabled.',
                    unconfirmedTerms: checkoutCheck.unconfirmedTerms,
                });
            }
            for (const reqSku of mergedMap.keys()) {
                const ed = state.editions[reqSku];
                if (!ed || (ed.status !== 'open_for_reservations' && ed.status !== 'balance_collection_open')) {
                    return res.status(400).json({ error: `Reservations are not currently open for ${reqSku}.` });
                }
            }
            const edition = state.editions[primarySku];
            const orderItems = Array.from(mergedMap.entries()).map(([itemSku, qty]) => ({
                sku: itemSku,
                quantity: qty,
                bookPricePaise: state.campaign.bookPricePaise * qty,
                depositPaise: state.campaign.depositPaise * qty,
                balancePaise: state.campaign.balancePaise * qty,
            }));
            const totalBookPricePaise = orderItems.reduce((s, it) => s + it.bookPricePaise, 0);
            const totalDepositPaise = orderItems.reduce((s, it) => s + it.depositPaise, 0);
            const totalBalancePaise = orderItems.reduce((s, it) => s + it.balancePaise, 0);
            const shippingPaise = (0, book_preorder_store_1.calculateShippingPaise)(state.campaign, pinCode);
            const couponCheck = resolveBookCouponPaise(body.couponCode);
            if (!couponCheck.valid) {
                return res.status(400).json({ error: couponCheck.error });
            }
            const depositPaise = couponCheck.fixedPaise ?? totalDepositPaise;
            const now = new Date().toISOString();
            const reservationId = `bres_${Date.now()}_${crypto_1.default.randomBytes(3).toString('hex')}`;
            const isFreeCoupon = Boolean(couponCheck.isFree && depositPaise === 0);
            let gwOrderId = `free_${reservationId}`;
            let keyId = '';
            let isTestMode = false;
            if (!isFreeCoupon) {
                const gw = (0, book_gateway_1.getBookGateway)();
                const gwOrder = await gw.createOrder({
                    amountPaise: depositPaise,
                    currency: 'INR',
                    receipt: reservationId,
                    notes: {
                        reservationId,
                        sku: primarySku,
                        totalCopies: String(totalCopies),
                        stage: 'deposit',
                        editionCode: edition.editionCode,
                        ...(couponCheck.code ? { couponCode: couponCheck.code } : {}),
                    },
                });
                gwOrderId = gwOrder.id;
                keyId = gw.publicKeyId;
                isTestMode = gw.isTestMode;
            }
            const reservation = {
                id: reservationId,
                campaignId: state.campaign.id,
                sku: primarySku,
                quantity: totalCopies,
                items: orderItems,
                uid: effectiveUid,
                email,
                emailVerified,
                buyerName,
                phone,
                shippingAddress: {
                    line1: String(shippingAddress.line1).trim(),
                    line2: shippingAddress.line2 ? String(shippingAddress.line2).trim() : '',
                    city: String(shippingAddress.city).trim(),
                    state: String(shippingAddress.state).trim(),
                    pinCode,
                },
                pinCode,
                shippingPaise,
                bookPricePaise: totalBookPricePaise,
                depositPaise: totalDepositPaise,
                balancePaise: totalBalancePaise,
                totalPaidPaise: 0,
                depositPaidPaise: 0,
                balancePaidPaise: 0,
                status: isFreeCoupon
                    ? edition.status === 'balance_collection_open'
                        ? 'balance_due'
                        : 'reservation_confirmed'
                    : 'awaiting_payment',
                termsSnapshot: {
                    version: state.campaign.version,
                    acceptedAt: now,
                    thresholdScope: state.campaign.thresholdScope,
                    bookPricePaise: totalBookPricePaise,
                    depositPaise: totalDepositPaise,
                    balancePaise: totalBalancePaise,
                    shippingPaise,
                    reservationTarget: state.campaign.reservationTarget,
                    fullyPaidTarget: state.campaign.fullyPaidTarget,
                    reservationDeadlineIst: state.campaign.reservationDeadlineIst,
                    balanceDeadlineIst: state.campaign.balanceDeadlineIst,
                    cancellationCutoffIst: state.campaign.cancellationCutoffIst,
                    refundInitiationWindow: state.campaign.refundInitiationWindow,
                },
                trackingNumber: null,
                courierName: null,
                dispatchedAt: null,
                createdAt: now,
                updatedAt: now,
            };
            const paymentId = `bpay_${Date.now()}_${crypto_1.default.randomBytes(3).toString('hex')}`;
            const paymentRec = {
                id: paymentId,
                reservationId,
                sku: primarySku,
                stage: 'deposit',
                gateway: 'razorpay',
                gatewayOrderId: gwOrderId,
                gatewayPaymentId: isFreeCoupon ? `free_pay_${reservationId}` : null,
                amountPaise: depositPaise,
                currency: 'INR',
                status: isFreeCoupon ? 'captured' : 'created',
                ineligibleReason: null,
                capturedAt: isFreeCoupon ? now : null,
                createdAt: now,
                updatedAt: now,
            };
            state.reservations[reservationId] = reservation;
            state.payments[paymentId] = paymentRec;
            if (isFreeCoupon) {
                await (0, book_mailer_1.queueBookEmail)(state, {
                    eventType: 'reservation_confirmed',
                    reservation,
                    edition,
                    campaign: state.campaign,
                });
                await evaluateCampaignProgressions(state);
            }
            (0, book_preorder_store_1.saveBookStore)(state);
            await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_reservations', reservationId, reservation);
            await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_payments', paymentId, paymentRec);
            const guestAccessToken = (0, book_preorder_store_1.signGuestOrderToken)(reservationId, email);
            return res.json({
                success: true,
                isFree: isFreeCoupon,
                reservation,
                orderId: gwOrderId,
                amountPaise: depositPaise,
                currency: 'INR',
                keyId,
                isTestMode,
                guestAccessToken,
            });
        });
    }
    catch (err) {
        console.error('[BookPreorder] Create reservation error:', err?.message || err);
        return res.status(500).json({ error: err?.message || 'Failed to create reservation' });
    }
});
router.post('/reservations/:id/balance-order', auth_1.optionalAuth, async (req, res) => {
    try {
        const reservationId = req.params.id;
        const guestToken = String(req.body?.token || req.headers['x-book-order-token'] || '');
        return await (0, book_preorder_store_1.withBookLock)(`res:${reservationId}`, async () => {
            const state = (0, book_preorder_store_1.loadBookStore)();
            const reservation = state.reservations[reservationId];
            if (!reservation) {
                return res.status(404).json({ error: 'Reservation not found' });
            }
            const tokenCheck = guestToken ? (0, book_preorder_store_1.verifyGuestOrderToken)(guestToken) : null;
            const authorized = (req.authUid && reservation.uid === req.authUid) ||
                (req.authEmail && reservation.email === req.authEmail.toLowerCase()) ||
                (tokenCheck?.valid && tokenCheck.reservationId === reservation.id);
            if (!authorized) {
                return res.status(401).json({ error: 'Unauthorized to access this reservation' });
            }
            const edition = state.editions[reservation.sku];
            if (!edition ||
                (edition.status !== 'balance_collection_open' && edition.status !== 'awaiting_print_decision')) {
                return res.status(400).json({ error: 'Balance collection is not open for this edition.' });
            }
            if (reservation.status !== 'balance_due' && reservation.status !== 'reservation_confirmed') {
                return res.status(400).json({ error: `Cannot collect balance in status: ${reservation.status}` });
            }
            const balanceDuePaise = reservation.balancePaise + reservation.shippingPaise;
            const gw = (0, book_gateway_1.getBookGateway)();
            const gwOrder = await gw.createOrder({
                amountPaise: balanceDuePaise,
                currency: 'INR',
                receipt: `${reservation.id}_bal`,
                notes: {
                    reservationId: reservation.id,
                    sku: reservation.sku,
                    stage: 'balance',
                },
            });
            const now = new Date().toISOString();
            const paymentId = `bpay_${Date.now()}_${crypto_1.default.randomBytes(3).toString('hex')}`;
            const paymentRec = {
                id: paymentId,
                reservationId: reservation.id,
                sku: reservation.sku,
                stage: 'balance',
                gateway: 'razorpay',
                gatewayOrderId: gwOrder.id,
                gatewayPaymentId: null,
                amountPaise: balanceDuePaise,
                currency: 'INR',
                status: 'created',
                ineligibleReason: null,
                capturedAt: null,
                createdAt: now,
                updatedAt: now,
            };
            state.payments[paymentId] = paymentRec;
            (0, book_preorder_store_1.saveBookStore)(state);
            await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_payments', paymentId, paymentRec);
            return res.json({
                success: true,
                orderId: gwOrder.id,
                amountPaise: balanceDuePaise,
                currency: 'INR',
                keyId: gw.publicKeyId,
                isTestMode: gw.isTestMode,
            });
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || 'Failed to create balance order' });
    }
});
router.post('/payments/verify', auth_1.optionalAuth, async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
            return res.status(400).json({ success: false, error: 'Missing Razorpay verification fields' });
        }
        const gw = (0, book_gateway_1.getBookGateway)();
        const sigValid = gw.verifyCheckoutSignature({
            orderId: String(razorpay_order_id),
            paymentId: String(razorpay_payment_id),
            signature: String(razorpay_signature),
        });
        if (!sigValid) {
            return res.status(400).json({ success: false, error: 'Invalid payment signature' });
        }
        // Independently fetch payment & order from Razorpay API — never trust client alone
        const [gwPayment, gwOrder] = await Promise.all([
            gw.fetchPayment(String(razorpay_payment_id)),
            gw.fetchOrder(String(razorpay_order_id)),
        ]);
        if (gwPayment.order_id !== gwOrder.id || gwPayment.status !== 'captured') {
            return res.status(400).json({
                success: false,
                error: `Payment is not captured (status: ${gwPayment.status})`,
            });
        }
        const applied = await applyCapturedPayment({
            gatewayOrderId: gwOrder.id,
            gatewayPaymentId: gwPayment.id,
            capturedAmountPaise: gwPayment.amount,
            currency: gwPayment.currency,
        });
        if (!applied.ok) {
            return res.status(400).json({ success: false, error: applied.error });
        }
        return res.json({
            success: true,
            duplicate: Boolean(applied.duplicate),
            refundedIneligible: Boolean(applied.refundedIneligible),
            reservation: applied.reservation,
            statusLabel: applied.reservation ? book_preorder_store_1.CUSTOMER_STATUS_LABELS[applied.reservation.status] : null,
        });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || 'Payment verification failed' });
    }
});
router.post('/webhook', async (req, res) => {
    try {
        const rawBody = req.rawBody || JSON.stringify(req.body || {});
        const signature = String(req.headers['x-razorpay-signature'] || '');
        const gw = (0, book_gateway_1.getBookGateway)();
        if (!gw.verifyWebhookSignature(rawBody, signature)) {
            return res.status(401).json({ error: 'Invalid webhook signature' });
        }
        const eventId = String(req.headers['x-razorpay-event-id'] || '').trim() ||
            crypto_1.default.createHash('sha256').update(rawBody).digest('hex');
        const eventType = String(req.body?.event || 'unknown');
        const stateCheck = (0, book_preorder_store_1.loadBookStore)();
        if (stateCheck.webhookEvents[eventId]) {
            return res.json({ ok: true, duplicateEvent: true });
        }
        if (eventType === 'payment.captured' || eventType === 'order.paid') {
            const payEntity = req.body?.payload?.payment?.entity;
            const ordEntity = req.body?.payload?.order?.entity;
            const orderId = payEntity?.order_id || ordEntity?.id;
            const paymentId = payEntity?.id;
            const amount = payEntity?.amount ?? ordEntity?.amount;
            const currency = payEntity?.currency || ordEntity?.currency || 'INR';
            if (orderId && paymentId) {
                await applyCapturedPayment({
                    gatewayOrderId: String(orderId),
                    gatewayPaymentId: String(paymentId),
                    capturedAmountPaise: Number(amount),
                    currency: String(currency),
                });
            }
        }
        else if (eventType === 'refund.processed' || eventType === 'refund.failed') {
            const rfEntity = req.body?.payload?.refund?.entity;
            if (rfEntity?.id) {
                const s = (0, book_preorder_store_1.loadBookStore)();
                const rfRec = Object.values(s.refunds).find((r) => r.gatewayRefundId === rfEntity.id);
                if (rfRec) {
                    await (0, book_preorder_store_1.withBookLock)(`res:${rfRec.reservationId}`, async () => {
                        const st = (0, book_preorder_store_1.loadBookStore)();
                        const rf = st.refunds[rfRec.id];
                        const resv = st.reservations[rf.reservationId];
                        const pay = st.payments[rf.paymentId];
                        const now = new Date().toISOString();
                        if (eventType === 'refund.processed') {
                            rf.status = 'processed';
                            rf.processedAt = now;
                            rf.updatedAt = now;
                            if (pay) {
                                pay.status = 'refunded';
                                pay.updatedAt = now;
                            }
                        }
                        else {
                            rf.status = 'needs_review';
                            rf.lastError = 'Webhook reported refund.failed';
                            rf.updatedAt = now;
                        }
                        if (resv) {
                            updateReservationRefundStatus(st, resv);
                            if (resv.status === 'refunded') {
                                await (0, book_mailer_1.queueBookEmail)(st, {
                                    eventType: 'refunded',
                                    reservation: resv,
                                    edition: st.editions[resv.sku],
                                    campaign: st.campaign,
                                    extra: { refundAmountPaise: rf.amountPaise, refundId: rf.gatewayRefundId || undefined },
                                });
                            }
                        }
                        (0, book_preorder_store_1.saveBookStore)(st);
                    });
                }
            }
        }
        await (0, book_preorder_store_1.withBookLock)('webhook:dedupe', async () => {
            const s = (0, book_preorder_store_1.loadBookStore)();
            s.webhookEvents[eventId] = { eventId, eventType, receivedAt: new Date().toISOString() };
            (0, book_preorder_store_1.saveBookStore)(s);
        });
        return res.json({ ok: true });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || 'Webhook processing error' });
    }
});
router.get('/orders', auth_1.optionalAuth, (req, res) => {
    if (!req.authUid && !req.authEmail) {
        return res.status(401).json({ error: 'Authentication required' });
    }
    const state = (0, book_preorder_store_1.loadBookStore)();
    const mine = Object.values(state.reservations)
        .filter((r) => (req.authUid && r.uid === req.authUid) ||
        (req.authEmail && r.email === req.authEmail.toLowerCase()))
        .map((r) => ({
        ...r,
        statusLabel: book_preorder_store_1.CUSTOMER_STATUS_LABELS[r.status],
        edition: state.editions[r.sku],
        refunds: Object.values(state.refunds).filter((rf) => rf.reservationId === r.id),
    }));
    res.json({ orders: mine });
});
router.get('/orders/:id', auth_1.optionalAuth, (req, res) => {
    const state = (0, book_preorder_store_1.loadBookStore)();
    const reservation = state.reservations[req.params.id];
    if (!reservation) {
        return res.status(404).json({ error: 'Order not found' });
    }
    const token = String(req.query.token || req.headers['x-book-order-token'] || '');
    const tokenCheck = token ? (0, book_preorder_store_1.verifyGuestOrderToken)(token) : null;
    const authorized = req.isAdmin ||
        (req.authUid && reservation.uid === req.authUid) ||
        (req.authEmail && reservation.email === req.authEmail.toLowerCase()) ||
        (tokenCheck?.valid && tokenCheck.reservationId === reservation.id);
    if (!authorized) {
        return res.status(401).json({ error: 'Valid account or signed order token required.' });
    }
    res.json({
        order: {
            ...reservation,
            statusLabel: book_preorder_store_1.CUSTOMER_STATUS_LABELS[reservation.status],
            edition: state.editions[reservation.sku],
            refunds: Object.values(state.refunds).filter((rf) => rf.reservationId === reservation.id),
        },
    });
});
router.post('/orders/:id/cancel', auth_1.optionalAuth, async (req, res) => {
    const reservationId = req.params.id;
    const token = String(req.body?.token || req.headers['x-book-order-token'] || '');
    return (0, book_preorder_store_1.withBookLock)(`res:${reservationId}`, async () => {
        const state = (0, book_preorder_store_1.loadBookStore)();
        const reservation = state.reservations[reservationId];
        if (!reservation)
            return res.status(404).json({ error: 'Order not found' });
        const tokenCheck = token ? (0, book_preorder_store_1.verifyGuestOrderToken)(token) : null;
        const authorized = req.isAdmin ||
            (req.authUid && reservation.uid === req.authUid) ||
            (req.authEmail && reservation.email === req.authEmail.toLowerCase()) ||
            (tokenCheck?.valid && tokenCheck.reservationId === reservation.id);
        if (!authorized)
            return res.status(401).json({ error: 'Unauthorized' });
        if (state.campaign.cancellationCutoffIst &&
            Date.now() > Date.parse(state.campaign.cancellationCutoffIst) &&
            !req.isAdmin) {
            return res.status(400).json({ error: 'Customer cancellation cutoff has passed.' });
        }
        if (['printing_confirmed', 'dispatched', 'refunded'].includes(reservation.status)) {
            return res.status(400).json({ error: `Cannot cancel order in status: ${reservation.status}` });
        }
        await triggerFullRefundForReservation(state, reservation, 'customer_cancellation');
        (0, book_preorder_store_1.saveBookStore)(state);
        return res.json({
            success: true,
            order: { ...reservation, statusLabel: book_preorder_store_1.CUSTOMER_STATUS_LABELS[reservation.status] },
        });
    });
});
// ==========================================
// 3. ADMIN & FULFILLMENT ROUTES
// ==========================================
router.get('/admin/dashboard', auth_1.requireAdmin, (_req, res) => {
    const state = (0, book_preorder_store_1.loadBookStore)();
    const counts = (0, book_preorder_store_1.computeCampaignCounts)(state);
    res.json({
        campaign: state.campaign,
        termsLocked: (0, book_preorder_store_1.hasAnyPaidReservations)(state),
        counts,
        editions: Object.values(state.editions),
        reservations: Object.values(state.reservations).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        payments: Object.values(state.payments).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        refunds: Object.values(state.refunds).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        auditLogs: state.auditLogs,
        emailOutbox: Object.values(state.emailOutbox).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    });
});
router.patch('/admin/campaign', auth_1.requireAdmin, async (req, res) => {
    const actor = getActor(req);
    return (0, book_preorder_store_1.withBookLock)('campaign:config', async () => {
        const state = (0, book_preorder_store_1.loadBookStore)();
        const body = req.body || {};
        const locked = (0, book_preorder_store_1.hasAnyPaidReservations)(state);
        const moneyFields = [
            'bookPricePaise',
            'depositPaise',
            'balancePaise',
            'shippingFlatPaise',
            'shippingMode',
            'shippingPinRules',
            'thresholdScope',
            'reservationTarget',
            'fullyPaidTarget',
        ];
        if (locked) {
            for (const field of moneyFields) {
                if (body[field] !== undefined) {
                    return res.status(409).json({
                        error: `Cannot modify money-affecting term "${field}" after paid reservations exist.`,
                    });
                }
            }
        }
        const c = state.campaign;
        const updatable = [
            'previewMode',
            'sandboxMode',
            'thresholdScope',
            'scopeApproved',
            'termsApproved',
            'bookPricePaise',
            'depositPaise',
            'balancePaise',
            'reservationTarget',
            'fullyPaidTarget',
            'reservationDeadlineIst',
            'balanceDeadlineIst',
            'cancellationCutoffIst',
            'shippingCoverage',
            'shippingMode',
            'shippingFlatPaise',
            'shippingPinRules',
            'refundInitiationWindow',
            'processorArrivalGuidance',
            'contactEmail',
            'contactPhone',
            'status',
        ];
        for (const k of updatable) {
            if (body[k] !== undefined) {
                c[k] = body[k];
            }
        }
        // Never allow livePaymentsEnabled via API unless BOOK_LIVE_PAYMENTS === 'true'
        c.livePaymentsEnabled = process.env.BOOK_LIVE_PAYMENTS === 'true' && Boolean(body.livePaymentsEnabled);
        c.version += 1;
        c.updatedAt = new Date().toISOString();
        if (body.editionStatus && body.sku && state.editions[body.sku]) {
            state.editions[body.sku].status = body.editionStatus;
            state.editions[body.sku].updatedAt = c.updatedAt;
        }
        if (body.editions && typeof body.editions === 'object') {
            for (const [sku, patch] of Object.entries(body.editions)) {
                const ed = state.editions[sku];
                if (!ed || !patch)
                    continue;
                if (patch.samplePdfUrl !== undefined)
                    ed.samplePdfUrl = patch.samplePdfUrl;
                if (patch.pageCount !== undefined)
                    ed.pageCount = patch.pageCount;
                if (patch.deliveryEstimate !== undefined)
                    ed.deliveryEstimate = patch.deliveryEstimate;
                if (patch.status !== undefined)
                    ed.status = patch.status;
                ed.updatedAt = c.updatedAt;
            }
        }
        (0, book_preorder_store_1.appendBookAuditLog)(state, actor.uid, actor.email, 'UPDATE_CAMPAIGN', c.id, body);
        (0, book_preorder_store_1.saveBookStore)(state);
        await (0, book_preorder_store_1.syncBookEntityToFirestore)('book_campaigns', c.id, c);
        res.json({ success: true, campaign: c, editions: Object.values(state.editions) });
    });
});
router.post('/admin/editions/:sku/confirm-printing', auth_1.requireAdmin, async (req, res) => {
    const actor = getActor(req);
    const sku = req.params.sku;
    return (0, book_preorder_store_1.withBookLock)(`print:${sku}`, async () => {
        const state = (0, book_preorder_store_1.loadBookStore)();
        const edition = state.editions[sku];
        if (!edition)
            return res.status(404).json({ error: 'Edition not found' });
        if (req.body?.confirmReconciled !== true) {
            return res.status(400).json({ error: 'Explicit reconciliation confirmation (confirmReconciled: true) is required.' });
        }
        const { fullyPaidTargetMet, counts } = getEditionTargetsMet(state, sku);
        if (!fullyPaidTargetMet) {
            return res.status(400).json({
                error: `Cannot confirm printing before fully paid target is met (${counts.fullyPaidCopies}/${state.campaign.fullyPaidTarget}).`,
            });
        }
        const now = new Date().toISOString();
        edition.status = 'printing_confirmed';
        edition.printingConfirmedAt = now;
        edition.printingConfirmedBy = actor.email || actor.uid;
        if (req.body?.deliveryEstimate) {
            edition.deliveryEstimate = String(req.body.deliveryEstimate);
        }
        edition.updatedAt = now;
        for (const r of Object.values(state.reservations)) {
            if (r.sku === sku && r.status === 'fully_paid_awaiting_print') {
                r.status = 'printing_confirmed';
                r.updatedAt = now;
                await (0, book_mailer_1.queueBookEmail)(state, {
                    eventType: 'printing_confirmed',
                    reservation: r,
                    edition,
                    campaign: state.campaign,
                });
            }
        }
        (0, book_preorder_store_1.appendBookAuditLog)(state, actor.uid, actor.email, 'CONFIRM_PRINTING', sku, {
            fullyPaidCopies: counts.fullyPaidCopies,
        });
        (0, book_preorder_store_1.saveBookStore)(state);
        return res.json({ success: true, edition });
    });
});
router.post('/admin/cancel-run', auth_1.requireAdmin, async (req, res) => {
    const actor = getActor(req);
    const scope = String(req.body?.scope || 'ALL');
    const reason = String(req.body?.reason || 'admin_cancelled_print_run');
    return (0, book_preorder_store_1.withBookLock)('campaign:cancel', async () => {
        const state = (0, book_preorder_store_1.loadBookStore)();
        const skus = scope === 'ALL'
            ? ['ASTRA-PRINCIPAL-EN', 'ASTRA-PRINCIPAL-HI']
            : [scope];
        const now = new Date().toISOString();
        let refundedReservations = 0;
        for (const sku of skus) {
            const ed = state.editions[sku];
            if (!ed)
                continue;
            ed.status = 'cancelled_refunding';
            ed.updatedAt = now;
            for (const r of Object.values(state.reservations)) {
                if (r.sku === sku &&
                    ['awaiting_payment', 'reservation_confirmed', 'balance_due', 'fully_paid_awaiting_print', 'printing_confirmed'].includes(r.status)) {
                    if (r.status === 'awaiting_payment') {
                        r.status = 'cancelled_by_customer';
                        r.updatedAt = now;
                    }
                    else {
                        await triggerFullRefundForReservation(state, r, reason);
                        refundedReservations++;
                    }
                }
            }
        }
        if (scope === 'ALL') {
            state.campaign.status = 'cancelled_refunding';
            state.campaign.updatedAt = now;
        }
        (0, book_preorder_store_1.appendBookAuditLog)(state, actor.uid, actor.email, 'CANCEL_PRINT_RUN', scope, {
            reason,
            refundedReservations,
        });
        (0, book_preorder_store_1.saveBookStore)(state);
        return res.json({ success: true, refundedReservations });
    });
});
router.post('/admin/reservations/:id/dispatch', auth_1.requireAdmin, async (req, res) => {
    const actor = getActor(req);
    const reservationId = req.params.id;
    return (0, book_preorder_store_1.withBookLock)(`res:${reservationId}`, async () => {
        const state = (0, book_preorder_store_1.loadBookStore)();
        const r = state.reservations[reservationId];
        if (!r)
            return res.status(404).json({ error: 'Reservation not found' });
        if (r.status !== 'printing_confirmed') {
            return res.status(400).json({ error: `Order must be printing_confirmed before dispatch (is ${r.status}).` });
        }
        const now = new Date().toISOString();
        r.trackingNumber = req.body?.trackingNumber ? String(req.body.trackingNumber) : null;
        r.courierName = req.body?.courierName ? String(req.body.courierName) : null;
        r.dispatchedAt = now;
        r.status = 'dispatched';
        r.updatedAt = now;
        await (0, book_mailer_1.queueBookEmail)(state, {
            eventType: 'dispatched',
            reservation: r,
            edition: state.editions[r.sku],
            campaign: state.campaign,
        });
        (0, book_preorder_store_1.appendBookAuditLog)(state, actor.uid, actor.email, 'DISPATCH_ORDER', r.id, {
            courierName: r.courierName,
            trackingNumber: r.trackingNumber,
        });
        (0, book_preorder_store_1.saveBookStore)(state);
        return res.json({ success: true, reservation: r });
    });
});
router.post('/admin/refunds/:refundId/retry', auth_1.requireAdmin, async (req, res) => {
    const actor = getActor(req);
    const refundId = req.params.refundId;
    return (0, book_preorder_store_1.withBookLock)(`refund:${refundId}`, async () => {
        const state = (0, book_preorder_store_1.loadBookStore)();
        const rf = state.refunds[refundId];
        if (!rf)
            return res.status(404).json({ error: 'Refund record not found' });
        if (rf.status === 'processed') {
            return res.json({ success: true, alreadyProcessed: true, refund: rf });
        }
        const gw = (0, book_gateway_1.getBookGateway)();
        const payment = state.payments[rf.paymentId];
        const reservation = state.reservations[rf.reservationId];
        rf.attempts += 1;
        try {
            // Check existing gateway refund first to prevent duplicate refunds
            if (rf.gatewayRefundId) {
                const existingGw = await gw.fetchRefund(rf.gatewayPaymentId, rf.gatewayRefundId);
                if (existingGw.status === 'processed') {
                    rf.status = 'processed';
                    rf.processedAt = new Date().toISOString();
                    rf.lastError = null;
                }
                else if (existingGw.status === 'failed') {
                    const retried = await gw.createRefund({
                        paymentId: rf.gatewayPaymentId,
                        amountPaise: rf.amountPaise,
                        notes: { reservationId: rf.reservationId, retryOf: rf.id },
                    });
                    rf.gatewayRefundId = retried.id;
                    rf.status = retried.status === 'processed' ? 'processed' : 'initiated';
                    if (rf.status === 'processed')
                        rf.processedAt = new Date().toISOString();
                }
            }
            else {
                const retried = await gw.createRefund({
                    paymentId: rf.gatewayPaymentId,
                    amountPaise: rf.amountPaise,
                    notes: { reservationId: rf.reservationId, retryOf: rf.id },
                });
                rf.gatewayRefundId = retried.id;
                rf.status = retried.status === 'processed' ? 'processed' : 'initiated';
                if (rf.status === 'processed') {
                    rf.processedAt = new Date().toISOString();
                    rf.lastError = null;
                }
            }
        }
        catch (err) {
            rf.status = 'needs_review';
            rf.lastError = err?.message || 'Refund retry failed';
        }
        rf.updatedAt = new Date().toISOString();
        if (payment && rf.status === 'processed') {
            payment.status = 'refunded';
            payment.updatedAt = rf.updatedAt;
        }
        if (reservation) {
            updateReservationRefundStatus(state, reservation);
            if (reservation.status === 'refunded') {
                await (0, book_mailer_1.queueBookEmail)(state, {
                    eventType: 'refunded',
                    reservation,
                    edition: state.editions[reservation.sku],
                    campaign: state.campaign,
                    extra: { refundAmountPaise: rf.amountPaise, refundId: rf.gatewayRefundId || undefined },
                });
            }
        }
        (0, book_preorder_store_1.appendBookAuditLog)(state, actor.uid, actor.email, 'RETRY_REFUND', rf.id, {
            status: rf.status,
            attempts: rf.attempts,
        });
        (0, book_preorder_store_1.saveBookStore)(state);
        return res.json({ success: rf.status !== 'needs_review', refund: rf });
    });
});
router.post('/admin/reconcile', auth_1.requireAdmin, async (req, res) => {
    const actor = getActor(req);
    const result = await runBookPreorderReconciliationJob();
    const state = (0, book_preorder_store_1.loadBookStore)();
    (0, book_preorder_store_1.appendBookAuditLog)(state, actor.uid, actor.email, 'RUN_RECONCILIATION', 'campaign', result);
    (0, book_preorder_store_1.saveBookStore)(state);
    res.json({ success: true, ...result });
});
router.get('/admin/fulfillment-export', auth_1.requireAdmin, (_req, res) => {
    const state = (0, book_preorder_store_1.loadBookStore)();
    const rows = Object.values(state.reservations).filter((r) => r.status === 'printing_confirmed' || r.status === 'dispatched');
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
        'reservation_id',
        'sku',
        'buyer_name',
        'phone',
        'email',
        'address_line1',
        'address_line2',
        'city',
        'state',
        'pin_code',
        'status',
        'total_paid_inr',
        'courier_name',
        'tracking_number',
    ].join(',');
    const lines = rows.map((r) => [
        r.id,
        r.sku,
        r.buyerName,
        r.phone,
        r.email,
        r.shippingAddress.line1,
        r.shippingAddress.line2 || '',
        r.shippingAddress.city,
        r.shippingAddress.state,
        r.pinCode,
        r.status,
        (r.totalPaidPaise / 100).toFixed(2),
        r.courierName || '',
        r.trackingNumber || '',
    ]
        .map(esc)
        .join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="astra-books-fulfillment.csv"');
    res.send([header, ...lines].join('\n'));
});
// ============================================================================
// Digital Books (2027 Compact Revision Guides — ₹149 instant PDF download)
// ============================================================================
function formatPublicDigitalOrder(order) {
    const token = (0, digital_books_store_1.signDigitalAccessToken)(order.id);
    return {
        id: order.id,
        skus: order.skus,
        email: order.email,
        buyerName: order.buyerName,
        phone: order.phone,
        amountPaise: order.amountPaise,
        currency: order.currency,
        status: order.status,
        paidAt: order.paidAt,
        createdAt: order.createdAt,
        accessToken: token,
        downloads: order.status === 'paid'
            ? order.skus.map((sku) => {
                const ed = (0, digital_books_store_1.getDigitalEdition)(sku, true);
                return {
                    sku,
                    slug: ed?.slug || sku,
                    labelEn: ed?.editionLabelEn || sku,
                    labelHi: ed?.editionLabelHi || sku,
                    pageCount: ed?.pageCount || 0,
                    filename: ed?.pdfFilename || `${sku}.pdf`,
                    pdfVersion: ed?.pdfVersion || 1,
                    downloadPath: `/books/digital/download/${encodeURIComponent(order.id)}/${encodeURIComponent(sku)}?token=${encodeURIComponent(token)}`,
                };
            })
            : [],
    };
}
router.get('/digital/catalog', (req, res) => {
    const store = (0, digital_books_store_1.loadDigitalCatalogStore)();
    const cms = (0, cms_store_1.loadCmsState)();
    const examId = String(req.query.examId || '').trim().toLowerCase();
    const allEditions = (0, digital_books_store_1.getAllDigitalEditions)(false);
    const filteredEditions = examId && examId !== 'all'
        ? allEditions.filter((e) => e.examId.toLowerCase() === examId)
        : allEditions;
    const bundles = (0, digital_books_store_1.getActiveDigitalBundles)();
    const payload = {
        schemaVersion: 1,
        booksVersion: Math.max(store.version || 1, cms.versions.books || 1),
        updatedAt: store.updatedAt,
        format: 'digital_pdf',
        // Backward-compatible legacy summary fields
        mrpPaise: filteredEditions[0]?.mrpPaise ?? digital_books_store_1.DIGITAL_BOOK_MRP_PAISE,
        pricePaise: filteredEditions[0]?.pricePaise ?? digital_books_store_1.DIGITAL_BOOK_PRICE_PAISE,
        comboMrpPaise: bundles[0]?.mrpPaise ?? digital_books_store_1.DIGITAL_BOOK_MRP_PAISE * 2,
        comboPricePaise: bundles[0]?.bundlePricePaise ?? digital_books_store_1.DIGITAL_BOOK_PRICE_PAISE * 2,
        editions: filteredEditions.map(({ pdfFilename: _hidden, ...pub }) => pub),
        bundles,
    };
    const etag = (0, cms_store_1.computeETag)(payload);
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    if (req.headers['if-none-match'] === etag) {
        return res.status(304).end();
    }
    return res.json(payload);
});
router.get('/digital/edition/:slug', (req, res) => {
    const ed = (0, digital_books_store_1.getDigitalEdition)(req.params.slug, false);
    if (!ed) {
        return res.status(404).json({ error: 'Digital book edition not found.' });
    }
    const { pdfFilename: _hidden, ...pub } = ed;
    return res.json({ success: true, edition: pub });
});
async function reconcilePendingDigitalOrders(orders, matcher) {
    const pending = Object.values(orders).filter((o) => o.status === 'created' && matcher(o));
    if (pending.length === 0)
        return false;
    let changed = false;
    try {
        const gw = (0, book_gateway_1.getBookGateway)();
        for (const o of pending.slice(0, 5)) {
            try {
                const pays = await gw.fetchOrderPayments(o.gatewayOrderId);
                const cap = (pays || []).find((p) => p.status === 'captured' && p.amount === o.amountPaise && String(p.currency || 'INR').toUpperCase() === 'INR');
                if (cap) {
                    const now = new Date().toISOString();
                    o.status = 'paid';
                    o.gatewayPaymentId = cap.id;
                    o.paidAt = now;
                    o.updatedAt = now;
                    orders[o.id] = o;
                    await (0, digital_books_store_1.syncDigitalOrderToFirestore)(o);
                    changed = true;
                }
            }
            catch { }
        }
        if (changed)
            (0, digital_books_store_1.saveDigitalOrders)(orders);
    }
    catch { }
    return changed;
}
router.post('/digital/create-order', auth_1.optionalAuth, async (req, res) => {
    try {
        const rawSkus = Array.isArray(req.body?.skus)
            ? req.body.skus
            : req.body?.sku
                ? [String(req.body.sku)]
                : [];
        const bundleId = req.body?.bundleId ? String(req.body.bundleId).trim() : null;
        const pricing = (0, digital_books_store_1.calculateDigitalOrderTotalPaise)(rawSkus, bundleId);
        if (!pricing.valid) {
            return res.status(400).json({ error: pricing.error || 'Please select a valid digital book edition.' });
        }
        const skus = pricing.skus;
        const buyerName = String(req.body?.buyerName || '').trim();
        const email = String(req.body?.email || req.authEmail || '').trim().toLowerCase();
        const phone = String(req.body?.phone || '').replace(/[^\d+]/g, '').trim();
        if (!buyerName || buyerName.length < 2) {
            return res.status(400).json({ error: 'Please enter your full name.' });
        }
        if (!email || !email.includes('@')) {
            return res.status(400).json({ error: 'Please enter a valid email address.' });
        }
        // Auto-reconcile any stuck orders for this buyer and prevent duplicate payment
        const existingOrders = (0, digital_books_store_1.loadDigitalOrders)();
        const isBuyer = (o) => o.email === email || Boolean(req.authUid && o.uid === req.authUid);
        await reconcilePendingDigitalOrders(existingOrders, isBuyer);
        const alreadyPaid = Object.values(existingOrders).find((o) => o.status === 'paid' && isBuyer(o) && skus.every((s) => o.skus.includes(s)));
        if (alreadyPaid) {
            return res.json({
                alreadyOwned: true,
                order: formatPublicDigitalOrder(alreadyPaid),
                digitalOrder: formatPublicDigitalOrder(alreadyPaid),
                accessToken: (0, digital_books_store_1.signDigitalAccessToken)(alreadyPaid.id),
            });
        }
        const amountPaise = pricing.amountPaise;
        const now = new Date().toISOString();
        const orderId = `dbk_${Date.now()}_${crypto_1.default.randomBytes(3).toString('hex')}`;
        // Free digital book order — unlock immediately without charging
        if (amountPaise === 0) {
            const freeOrder = {
                id: orderId,
                skus,
                uid: req.authUid || null,
                email,
                buyerName,
                phone,
                amountPaise: 0,
                currency: 'INR',
                status: 'paid',
                gatewayOrderId: `free_${orderId}`,
                gatewayPaymentId: null,
                bundleId: pricing.bundleApplied,
                paidAt: now,
                createdAt: now,
                updatedAt: now,
            };
            const orders = (0, digital_books_store_1.loadDigitalOrders)();
            orders[freeOrder.id] = freeOrder;
            (0, digital_books_store_1.saveDigitalOrders)(orders);
            await (0, digital_books_store_1.syncDigitalOrderToFirestore)(freeOrder);
            return res.json({
                alreadyOwned: false,
                freeUnlocked: true,
                order: formatPublicDigitalOrder(freeOrder),
                digitalOrder: formatPublicDigitalOrder(freeOrder),
                accessToken: (0, digital_books_store_1.signDigitalAccessToken)(freeOrder.id),
            });
        }
        const gw = (0, book_gateway_1.getBookGateway)();
        const gwOrder = await gw.createOrder({
            amountPaise,
            currency: 'INR',
            receipt: orderId,
            notes: {
                type: 'digital_book',
                orderId,
                skus: skus.join(','),
                email,
            },
        });
        const order = {
            id: orderId,
            skus,
            uid: req.authUid || null,
            email,
            buyerName,
            phone,
            amountPaise,
            currency: 'INR',
            status: 'created',
            gatewayOrderId: gwOrder.id,
            gatewayPaymentId: null,
            paidAt: null,
            createdAt: now,
            updatedAt: now,
        };
        const orders = (0, digital_books_store_1.loadDigitalOrders)();
        orders[order.id] = order;
        (0, digital_books_store_1.saveDigitalOrders)(orders);
        await (0, digital_books_store_1.syncDigitalOrderToFirestore)(order);
        return res.json({
            orderId: gwOrder.id,
            keyId: gw.publicKeyId,
            amountPaise,
            currency: 'INR',
            digitalOrder: formatPublicDigitalOrder(order),
            accessToken: (0, digital_books_store_1.signDigitalAccessToken)(order.id),
        });
    }
    catch (err) {
        console.error('[DigitalBooks] create-order failed:', err?.message || err);
        return res.status(500).json({ error: err?.message || 'Failed to create payment order.' });
    }
});
router.post('/digital/verify-payment', auth_1.optionalAuth, async (req, res) => {
    try {
        const orderId = String(req.body?.razorpay_order_id || '').trim();
        const paymentId = String(req.body?.razorpay_payment_id || '').trim();
        const signature = String(req.body?.razorpay_signature || '').trim();
        if (!orderId || !paymentId || !signature) {
            return res.status(400).json({ error: 'Missing payment verification parameters.' });
        }
        const gw = (0, book_gateway_1.getBookGateway)();
        const valid = gw.verifyCheckoutSignature({ orderId, paymentId, signature });
        if (!valid) {
            return res.status(400).json({ error: 'Invalid payment signature.' });
        }
        const orders = (0, digital_books_store_1.loadDigitalOrders)();
        const order = Object.values(orders).find((o) => o.gatewayOrderId === orderId);
        if (!order) {
            return res.status(404).json({ error: 'Digital book order not found.' });
        }
        if (order.status !== 'paid') {
            const now = new Date().toISOString();
            order.status = 'paid';
            order.gatewayPaymentId = paymentId;
            order.paidAt = now;
            order.updatedAt = now;
            if (!order.uid && req.authUid)
                order.uid = req.authUid;
            orders[order.id] = order;
            (0, digital_books_store_1.saveDigitalOrders)(orders);
            await (0, digital_books_store_1.syncDigitalOrderToFirestore)(order);
        }
        return res.json({
            ok: true,
            order: formatPublicDigitalOrder(order),
        });
    }
    catch (err) {
        console.error('[DigitalBooks] verify-payment failed:', err?.message || err);
        return res.status(500).json({ error: err?.message || 'Payment verification failed.' });
    }
});
router.get('/digital/my-orders', auth_1.optionalAuth, async (req, res) => {
    const orders = (0, digital_books_store_1.loadDigitalOrders)();
    const qOrderId = String(req.query.id || '').trim();
    const qToken = String(req.query.token || '').trim();
    const authUid = req.authUid || null;
    const authEmail = (req.authEmail || '').trim().toLowerCase();
    const matchesOwner = (o) => {
        if (qOrderId && qToken && o.id === qOrderId && (0, digital_books_store_1.verifyDigitalAccessToken)(o.id, qToken)) {
            return true;
        }
        if (authUid && o.uid === authUid)
            return true;
        if (authEmail && o.email === authEmail)
            return true;
        return false;
    };
    await reconcilePendingDigitalOrders(orders, matchesOwner);
    const matched = Object.values(orders).filter(matchesOwner);
    matched.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return res.json({
        orders: matched.map(formatPublicDigitalOrder),
    });
});
router.get('/digital/download/:orderId/:sku', auth_1.optionalAuth, (req, res) => {
    const orderId = String(req.params.orderId || '').trim();
    const skuParam = String(req.params.sku || '').trim();
    const token = String(req.query.token || '').trim();
    const ed = (0, digital_books_store_1.getDigitalEdition)(skuParam);
    if (!ed) {
        return res.status(404).json({ error: 'Edition not found.' });
    }
    const orders = (0, digital_books_store_1.loadDigitalOrders)();
    const order = orders[orderId];
    if (!order) {
        return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.status !== 'paid') {
        return res.status(403).json({ error: 'Payment not completed for this order.' });
    }
    if (!order.skus.includes(ed.sku)) {
        return res.status(403).json({ error: 'This edition is not included in your order.' });
    }
    const tokenOk = (0, digital_books_store_1.verifyDigitalAccessToken)(order.id, token);
    const ownerOk = (req.authUid && order.uid === req.authUid) ||
        (req.authEmail && order.email === req.authEmail.toLowerCase());
    if (!tokenOk && !ownerOk) {
        return res.status(403).json({ error: 'Access denied.' });
    }
    const pdfPath = (0, digital_books_store_1.getDigitalPdfPath)(ed.sku);
    if (!pdfPath) {
        return res.status(503).json({ error: 'Digital PDF file is currently unavailable on the server.' });
    }
    const inline = String(req.query.inline || '') === '1';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${ed.pdfFilename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.sendFile(pdfPath);
});
exports.default = router;
//# sourceMappingURL=books.js.map