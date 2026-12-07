import React from 'react';
import LegalPageLayout from '@/components/chalkboard/LegalPageLayout';

export default function ContactScreen() {
  return (
    <LegalPageLayout
      title="Contact Us"
      subtitle="Reach our support team for payment help, account queries, or academic feedback."
      sections={[
        {
          heading: '1. Customer Support & Contact',
          body: 'Email: eryzalabs@gmail.com\nPhone / WhatsApp: +917607117079\nWe aim to respond to all support, refund, and technical queries within 24 hours.',
        },
        {
          heading: '2. Support Hours',
          body: 'Monday to Saturday, 9:00 AM – 8:00 PM IST (excluding national holidays).',
        },
        {
          heading: '3. Business & Platform Details',
          body: 'Platform: Astra Exam AI\nOperated by: Eryza Labs\nWebsites: https://astraa.study · https://astra.eryzalabs.cloud',
        },
        {
          heading: '4. Payment & Order Queries',
          body: 'When contacting us about a payment or pass activation, please include your registered email address and Razorpay Payment ID / Order ID (or 12-digit UPI UTR) so we can assist you immediately.',
        },
      ]}
    />
  );
}
