import React from 'react';
import LegalPageLayout from '@/components/chalkboard/LegalPageLayout';

export default function PrivacyScreen() {
  return (
    <LegalPageLayout
      title="Privacy Policy"
      subtitle="How Astra Exam AI collects, uses, and protects your information."
      sections={[
        {
          heading: '1. Information We Collect',
          body: 'When you create an account or purchase a pass, we may collect your name, email address, phone number (for payment verification and receipts), exam preferences, test attempt responses, and analytics events.',
        },
        {
          heading: '2. How We Use Information',
          body: 'We use your data to authenticate your account, score mock tests, track topic-wise accuracy and progress, deliver AI study assistance, verify payments, and prevent abuse or duplicate test submissions.',
        },
        {
          heading: '3. Payment Security',
          body: 'We do not store your credit/debit card numbers, netbanking credentials, or UPI PINs on our servers. All online payments are handled directly by PCI-DSS compliant payment partners such as Razorpay.',
        },
        {
          heading: '4. Data Sharing & Third-Party Services',
          body: 'We use trusted infrastructure providers (such as Google Firebase for authentication/database and Razorpay for payment processing) strictly to operate the service. We never sell your personal data to third parties.',
        },
        {
          heading: '5. Data Retention & Deletion',
          body: 'You may request deletion of your account and associated test history at any time by writing to eryzalabs@gmail.com from your registered email address.',
        },
      ]}
    />
  );
}
