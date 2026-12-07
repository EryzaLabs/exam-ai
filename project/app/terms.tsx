import React from 'react';
import LegalPageLayout from '@/components/chalkboard/LegalPageLayout';

export default function TermsScreen() {
  return (
    <LegalPageLayout
      title="Terms and Conditions"
      subtitle="Please read these terms carefully before using Astra Exam AI."
      sections={[
        {
          heading: '1. Acceptance of Terms',
          body: 'By accessing or using Astra Exam AI (operated by Eryza Labs) via astraa.study, astra.eryzalabs.cloud, or our mobile/web applications, you agree to be bound by these Terms and Conditions and our Privacy Policy.',
        },
        {
          heading: '2. Educational Services & Accounts',
          body: 'Astra Exam AI provides online mock tests, previous year question practice, performance analytics, and AI-assisted study explanations for competitive teaching and principal examinations. You are responsible for maintaining the confidentiality of your account credentials and for all activity under your account.',
        },
        {
          heading: '3. Passes, Payments & Access',
          body: 'Paid passes (including Monthly, Lifetime, TGT, PGT, and AI Test credits) grant non-transferable, single-user access to the corresponding digital test series for the stated duration. Payments are processed securely through authorized payment gateways (such as Razorpay and UPI).',
        },
        {
          heading: '4. Acceptable Use & Intellectual Property',
          body: 'All mock test compilations, bilingual explanations, analytics interfaces, and software belong to Astra Exam AI / Eryza Labs. You may not scrape, redistribute, resell, or share account access with third parties.',
        },
        {
          heading: '5. Disclaimer',
          body: 'While we strive for accuracy across all questions and official answer keys, Astra Exam AI is an independent preparation platform and is not affiliated with UPSC, UPPSC, DSSSB, or any government body.',
        },
        {
          heading: '6. Contact & Governing Law',
          body: 'These terms are governed by the laws of India. For any questions regarding these Terms, contact us at eryzalabs@gmail.com or +917607117079.',
        },
      ]}
    />
  );
}
