import React from 'react';
import LegalPageLayout from '@/components/chalkboard/LegalPageLayout';

export default function RefundScreen() {
  return (
    <LegalPageLayout
      title="Cancellation and Refund Policy"
      subtitle="Clear terms for pass cancellations, duplicate charges, and refund requests."
      sections={[
        {
          heading: '1. Digital Passes & Instant Access',
          body: 'All Astra Exam AI passes and test credits are digital educational products that are activated immediately upon successful payment verification. Once a paid pass has been activated and used, it is generally non-refundable.',
        },
        {
          heading: '2. Eligible Refund Cases',
          body: 'You are eligible for a full refund in the following cases:\n• Duplicate payment charged for the same order or plan.\n• Amount debited from your bank/UPI/card but pass not activated within 24 hours.\n• Technical failure on our platform preventing access to the purchased pass that cannot be resolved by our support team.',
        },
        {
          heading: '3. Cancellation',
          body: 'All passes are one-time payments with no automatic recurring billing, so you will never be charged automatically for renewals.',
        },
        {
          heading: '4. Refund Timeline',
          body: 'To request a refund, email eryzalabs@gmail.com (or call/WhatsApp +917607117079) within 7 days of the transaction with your registered email, order ID / payment ID, and reason. Approved refunds are processed within 5–7 business days back to the original payment method.',
        },
      ]}
    />
  );
}
