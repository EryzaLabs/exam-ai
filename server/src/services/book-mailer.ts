import {
  BookCampaignConfig,
  BookEdition,
  BookEmailOutboxItem,
  BookReservation,
  BookStoreState,
  CUSTOMER_STATUS_LABELS,
  syncBookEntityToFirestore,
} from './book-preorder-store';

export type BookEmailEventType =
  | 'reservation_confirmed'
  | 'balance_due'
  | 'fully_paid_awaiting_print'
  | 'printing_confirmed'
  | 'dispatched'
  | 'refund_initiated'
  | 'refunded';

function formatInr(paise: number): string {
  return `₹${(paise / 100).toFixed(paise % 100 === 0 ? 0 : 2)}`;
}

function buildEmailContent(
  eventType: BookEmailEventType,
  reservation: BookReservation,
  edition: BookEdition,
  campaign: BookCampaignConfig,
  extra?: { refundAmountPaise?: number; refundId?: string; statusLink?: string }
): { subject: string; bodyText: string } {
  const editionName = `${edition.titleEn} (${edition.editionLabelEn})`;
  const statusLabel = CUSTOMER_STATUS_LABELS[reservation.status]?.en || reservation.status;
  const linkLine = extra?.statusLink ? `\nOrder Status Link: ${extra.statusLink}` : '';

  switch (eventType) {
    case 'reservation_confirmed':
      return {
        subject: `[Astra Books] Reservation Confirmed — ${edition.sku} (${reservation.id})`,
        bodyText:
          `Hello ${reservation.buyerName},\n\n` +
          `Your preorder reservation deposit of ${formatInr(reservation.depositPaidPaise)} for the physical book:\n` +
          `${editionName}\n` +
          `Status: ${statusLabel}\n` +
          `Book Price: ${formatInr(reservation.bookPricePaise)} | Balance Due Later (if campaign advances): ${formatInr(reservation.balancePaise + reservation.shippingPaise)} (incl. shipping ${formatInr(reservation.shippingPaise)})\n` +
          `Terms: Conditional preorder. Printing happens only if targets are met. 100% refund to original payment method if the run does not proceed.` +
          linkLine,
      };
    case 'balance_due':
      return {
        subject: `[Astra Books] Balance Payment Open — ${edition.sku} (${reservation.id})`,
        bodyText:
          `Hello ${reservation.buyerName},\n\n` +
          `The reservation target has been reached! Please complete your remaining balance of ${formatInr(reservation.balancePaise + reservation.shippingPaise)} before ${campaign.balanceDeadlineIst || 'the stated deadline'}.\n` +
          `Note: Hitting the deposit target does not confirm printing yet; printing starts only after the fully paid target is met.` +
          linkLine,
      };
    case 'fully_paid_awaiting_print':
      return {
        subject: `[Astra Books] Balance Received — ${edition.sku} (${reservation.id})`,
        bodyText:
          `Hello ${reservation.buyerName},\n\n` +
          `We have received your full payment (${formatInr(reservation.totalPaidPaise)} total). Status: ${statusLabel}.` +
          linkLine,
      };
    case 'printing_confirmed':
      return {
        subject: `[Astra Books] Printing Confirmed — ${edition.sku} (${reservation.id})`,
        bodyText:
          `Hello ${reservation.buyerName},\n\n` +
          `Printing has been confirmed for ${editionName}!` +
          (edition.deliveryEstimate ? `\nEstimated dispatch: ${edition.deliveryEstimate}` : '') +
          linkLine,
      };
    case 'dispatched':
      return {
        subject: `[Astra Books] Book Dispatched — ${edition.sku} (${reservation.id})`,
        bodyText:
          `Hello ${reservation.buyerName},\n\n` +
          `Your physical copy of ${editionName} has been dispatched.` +
          (reservation.courierName ? `\nCourier: ${reservation.courierName}` : '') +
          (reservation.trackingNumber ? `\nTracking: ${reservation.trackingNumber}` : '') +
          linkLine,
      };
    case 'refund_initiated':
      return {
        subject: `[Astra Books] Refund Initiated — ${edition.sku} (${reservation.id})`,
        bodyText:
          `Hello ${reservation.buyerName},\n\n` +
          `A full refund of ${formatInr(extra?.refundAmountPaise ?? reservation.totalPaidPaise)} to your original payment method has been initiated.` +
          (campaign.processorArrivalGuidance ? `\nArrival estimate: ${campaign.processorArrivalGuidance}` : '') +
          linkLine,
      };
    case 'refunded':
      return {
        subject: `[Astra Books] Refund Completed — ${edition.sku} (${reservation.id})`,
        bodyText:
          `Hello ${reservation.buyerName},\n\n` +
          `Your refund of ${formatInr(extra?.refundAmountPaise ?? reservation.totalPaidPaise)} has been processed by the payment gateway` +
          (extra?.refundId ? ` (Refund ID: ${extra.refundId})` : '') +
          `.` +
          linkLine,
      };
  }
}

export async function queueBookEmail(
  state: BookStoreState,
  params: {
    eventType: BookEmailEventType;
    reservation: BookReservation;
    edition: BookEdition;
    campaign: BookCampaignConfig;
    dedupeSuffix?: string;
    extra?: { refundAmountPaise?: number; refundId?: string; statusLink?: string };
  }
): Promise<BookEmailOutboxItem | null> {
  const dedupeKey = `${params.reservation.id}:${params.eventType}${params.dedupeSuffix ? `:${params.dedupeSuffix}` : ''}`;
  if (state.emailOutbox[dedupeKey]) {
    return null; // Already queued/sent — strict deduplication
  }

  const { subject, bodyText } = buildEmailContent(
    params.eventType,
    params.reservation,
    params.edition,
    params.campaign,
    params.extra
  );

  // Never send real customer emails in sandbox unless explicitly enabled
  const liveEmailsEnabled = process.env.BOOK_EMAILS_ENABLED === 'true';

  const item: BookEmailOutboxItem = {
    dedupeKey,
    reservationId: params.reservation.id,
    eventType: params.eventType,
    toEmail: params.reservation.email,
    subject,
    bodyText,
    status: liveEmailsEnabled ? 'sent' : 'queued_sandbox',
    createdAt: new Date().toISOString(),
  };

  state.emailOutbox[dedupeKey] = item;
  await syncBookEntityToFirestore('book_email_outbox', dedupeKey, item);
  return item;
}
