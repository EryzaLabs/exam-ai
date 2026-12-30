import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getFirestoreAdmin } from '../firebase-admin';

export type DigitalBookSku =
  | 'ASTRA-DIGITAL-EN'
  | 'ASTRA-DIGITAL-HI'
  | 'ASTRA-UPESSC-EN'
  | 'ASTRA-UPESSC-HI';

export interface DigitalBookEdition {
  sku: DigitalBookSku;
  slug: 'english' | 'hindi' | 'upessc-english' | 'upessc-hindi';
  editionCode: 'EN' | 'HI';
  format: 'digital_pdf';
  mrpPaise: number;
  pricePaise: number;
  titleEn: string;
  titleHi: string;
  subtitleEn: string;
  subtitleHi: string;
  editionLabelEn: string;
  editionLabelHi: string;
  highlightsEn: string[];
  highlightsHi: string[];
  coverImagePath: string;
  samplePdfUrl: string;
  pdfFilename: string;
  pageCount: number;
}

export interface DigitalBookOrder {
  id: string;
  skus: DigitalBookSku[];
  uid: string | null;
  email: string;
  buyerName: string;
  phone: string;
  amountPaise: number;
  currency: 'INR';
  status: 'created' | 'paid' | 'failed';
  gatewayOrderId: string;
  gatewayPaymentId: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const DIGITAL_BOOK_MRP_PAISE = 99900; // ₹999 MRP
export const DIGITAL_BOOK_PRICE_PAISE = 14900; // ₹149 per digital edition

export const DIGITAL_BOOK_EDITIONS: DigitalBookEdition[] = [
  {
    sku: 'ASTRA-DIGITAL-EN',
    slug: 'english',
    editionCode: 'EN',
    format: 'digital_pdf',
    mrpPaise: DIGITAL_BOOK_MRP_PAISE,
    pricePaise: DIGITAL_BOOK_PRICE_PAISE,
    titleEn: 'Astra Principal & VP Compact Revision Guide 2027 (Digital PDF)',
    titleHi: 'अस्त्रा प्रधानाचार्य एवं उप-प्रधानाचार्य कॉम्पैक्ट रिवीजन गाइड 2027 (अंग्रेज़ी PDF)',
    subtitleEn:
      'Best for fast, focused revision — includes a complete 10-Day Study Plan covering Education Policy, Pedagogy, Administration, Service Rules & Finance.',
    subtitleHi:
      'तेज़ और सटीक रिवीजन के लिए सर्वोत्तम — 10-दिवसीय अध्ययन योजना के साथ संपूर्ण शिक्षा नीति, शिक्षाशास्त्र, प्रशासन, सेवा नियम और वित्त।',
    editionLabelEn: 'English Digital Edition',
    editionLabelHi: 'अंग्रेज़ी डिजिटल संस्करण',
    highlightsEn: [
      'Instant PDF download right after payment',
      'Includes structured 10-Day Revision Study Plan',
      '300 compact, exam-focused pages (2027 Edition)',
      'Works on phone, tablet, laptop & print-friendly',
      'One-time ₹149 payment — lifetime access in My Books',
    ],
    highlightsHi: [
      'भुगतान के तुरंत बाद PDF डाउनलोड',
      'व्यवस्थित 10-दिवसीय रिवीजन अध्ययन योजना शामिल',
      '300 कॉम्पैक्ट, परीक्षा-केंद्रित पृष्ठ (2027 संस्करण)',
      'मोबाइल, टैबलेट और लैपटॉप पर पढ़ सकते हैं',
      'एक बार ₹149 — My Books में आजीवन एक्सेस',
    ],
    coverImagePath: '/images/books/astra-principal-english-2027.webp',
    samplePdfUrl: '/samples/books/astra-principal-english-2027-sample.pdf',
    pdfFilename: 'astra-principal-english-2027.pdf',
    pageCount: 300,
  },
  {
    sku: 'ASTRA-DIGITAL-HI',
    slug: 'hindi',
    editionCode: 'HI',
    format: 'digital_pdf',
    mrpPaise: DIGITAL_BOOK_MRP_PAISE,
    pricePaise: DIGITAL_BOOK_PRICE_PAISE,
    titleEn: 'अस्त्रा प्रधानाचार्य एवं उप-प्रधानाचार्य कॉम्पैक्ट रिवीजन गाइड 2027 (हिंदी PDF)',
    titleHi: 'अस्त्रा प्रधानाचार्य एवं उप-प्रधानाचार्य कॉम्पैक्ट रिवीजन गाइड 2027 (हिंदी PDF)',
    subtitleEn:
      'तेज़ और सटीक रिवीजन के लिए सर्वोत्तम — 10-दिवसीय अध्ययन योजना के साथ संपूर्ण शिक्षा नीति, शिक्षाशास्त्र, प्रशासन, सेवा नियम और वित्त।',
    subtitleHi:
      'तेज़ और सटीक रिवीजन के लिए सर्वोत्तम — 10-दिवसीय अध्ययन योजना के साथ संपूर्ण शिक्षा नीति, शिक्षाशास्त्र, प्रशासन, सेवा नियम और वित्त।',
    editionLabelEn: 'Hindi Digital Edition',
    editionLabelHi: 'हिंदी डिजिटल संस्करण',
    highlightsEn: [
      'Instant PDF download right after payment',
      'Includes structured 10-Day Revision Study Plan',
      '299 compact, exam-focused pages (2027 Edition)',
      'Clean Hindi typography — phone, tablet & laptop ready',
      'One-time ₹149 payment — lifetime access in My Books',
    ],
    highlightsHi: [
      'भुगतान के तुरंत बाद PDF डाउनलोड',
      'व्यवस्थित 10-दिवसीय रिवीजन अध्ययन योजना शामिल',
      '299 कॉम्पैक्ट, परीक्षा-केंद्रित पृष्ठ (2027 संस्करण)',
      'स्पष्ट हिंदी फ़ॉन्ट — मोबाइल, टैबलेट और लैपटॉप पर उपयोगी',
      'एक बार ₹149 — My Books में आजीवन एक्सेस',
    ],
    coverImagePath: '/images/books/astra-principal-hindi-2027.webp',
    samplePdfUrl: '/samples/books/astra-principal-hindi-2027-sample.pdf',
    pdfFilename: 'astra-principal-hindi-2027.pdf',
    pageCount: 299,
  },
  {
    sku: 'ASTRA-UPESSC-EN',
    slug: 'upessc-english',
    editionCode: 'EN',
    format: 'digital_pdf',
    mrpPaise: DIGITAL_BOOK_MRP_PAISE,
    pricePaise: DIGITAL_BOOK_PRICE_PAISE,
    titleEn: 'UPESSC Principal — Intermediate Colleges Revision Handbook (Expanded English PDF)',
    titleHi: 'UPESSC प्रधानाचार्य — इंटरमीडिएट कॉलेज रिवीजन हैंडबुक (विस्तृत अंग्रेज़ी PDF)',
    subtitleEn:
      'Expanded 2026–27 Uttar Pradesh edition covering UPESSC Principal syllabus, administration, education policy, service rules & pedagogy in depth.',
    subtitleHi:
      'उत्तर प्रदेश 2026–27 विस्तृत संस्करण — UPESSC प्रधानाचार्य पाठ्यक्रम, प्रशासन, शिक्षा नीति, सेवा नियम और शिक्षाशास्त्र।',
    editionLabelEn: 'UPESSC English (Expanded)',
    editionLabelHi: 'UPESSC अंग्रेज़ी (विस्तृत)',
    highlightsEn: [
      'Instant PDF download right after payment',
      '306 expanded, exam-focused pages (UPESSC 2026–27)',
      'Covers Intermediate Colleges Principal syllabus in full',
      'Works on phone, tablet, laptop & print-friendly',
      'One-time ₹149 payment — lifetime access in My Books',
    ],
    highlightsHi: [
      'भुगतान के तुरंत बाद PDF डाउनलोड',
      '306 विस्तृत, परीक्षा-केंद्रित पृष्ठ (UPESSC 2026–27)',
      'इंटरमीडिएट कॉलेज प्रधानाचार्य पाठ्यक्रम का पूर्ण कवरेज',
      'मोबाइल, टैबलेट और लैपटॉप पर पढ़ सकते हैं',
      'एक बार ₹149 — My Books में आजीवन एक्सेस',
    ],
    coverImagePath: '/images/books/astra-upessc-principal-english.webp',
    samplePdfUrl: '/samples/books/astra-upessc-principal-english-sample.pdf',
    pdfFilename: 'astra-upessc-principal-english.pdf',
    pageCount: 306,
  },
  {
    sku: 'ASTRA-UPESSC-HI',
    slug: 'upessc-hindi',
    editionCode: 'HI',
    format: 'digital_pdf',
    mrpPaise: DIGITAL_BOOK_MRP_PAISE,
    pricePaise: DIGITAL_BOOK_PRICE_PAISE,
    titleEn: 'UPESSC प्रधानाचार्य — इंटरमीडिएट कॉलेज त्वरित पुनरावृत्ति पुस्तक (विस्तृत हिन्दी PDF)',
    titleHi: 'UPESSC प्रधानाचार्य — इंटरमीडिएट कॉलेज त्वरित पुनरावृत्ति पुस्तक (विस्तृत हिन्दी PDF)',
    subtitleEn:
      'Expanded 2026–27 Uttar Pradesh Hindi edition covering UPESSC Principal syllabus, administration, education policy, service rules & pedagogy.',
    subtitleHi:
      'उत्तर प्रदेश 2026–27 विस्तृत हिन्दी संस्करण — UPESSC प्रधानाचार्य पाठ्यक्रम, प्रशासन, शिक्षा नीति, सेवा नियम और शिक्षाशास्त्र।',
    editionLabelEn: 'UPESSC Hindi (Expanded)',
    editionLabelHi: 'UPESSC हिन्दी (विस्तृत)',
    highlightsEn: [
      'Instant PDF download right after payment',
      '308 expanded, exam-focused pages (UPESSC 2026–27)',
      'Clean Hindi typography — phone, tablet & laptop ready',
      'Covers Intermediate Colleges Principal syllabus in full',
      'One-time ₹149 payment — lifetime access in My Books',
    ],
    highlightsHi: [
      'भुगतान के तुरंत बाद PDF डाउनलोड',
      '308 विस्तृत, परीक्षा-केंद्रित पृष्ठ (UPESSC 2026–27)',
      'स्पष्ट हिंदी फ़ॉन्ट — मोबाइल, टैबलेट और लैपटॉप पर उपयोगी',
      'इंटरमीडिएट कॉलेज प्रधानाचार्य पाठ्यक्रम का पूर्ण कवरेज',
      'एक बार ₹149 — My Books में आजीवन एक्सेस',
    ],
    coverImagePath: '/images/books/astra-upessc-principal-hindi.webp',
    samplePdfUrl: '/samples/books/astra-upessc-principal-hindi-sample.pdf',
    pdfFilename: 'astra-upessc-principal-hindi.pdf',
    pageCount: 308,
  },
];

export const DIGITAL_BOOKS_DIR = path.resolve(process.cwd(), 'data/digital_books');
const ORDERS_FILE = path.resolve(process.cwd(), 'data/digital_book_orders.json');

export function getDigitalEdition(skuOrSlug: string): DigitalBookEdition | undefined {
  const key = String(skuOrSlug || '').trim().toLowerCase();
  return DIGITAL_BOOK_EDITIONS.find(
    (e) => e.sku.toLowerCase() === key || e.slug === key || e.editionCode.toLowerCase() === key
  );
}

export function loadDigitalOrders(): Record<string, DigitalBookOrder> {
  try {
    if (!fs.existsSync(ORDERS_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf-8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveDigitalOrders(orders: Record<string, DigitalBookOrder>): void {
  fs.mkdirSync(path.dirname(ORDERS_FILE), { recursive: true });
  const tmp = `${ORDERS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(orders, null, 2), 'utf-8');
  fs.renameSync(tmp, ORDERS_FILE);
}

export async function syncDigitalOrderToFirestore(order: DigitalBookOrder): Promise<void> {
  try {
    const db = getFirestoreAdmin();
    if (!db) return;
    await db.collection('digital_book_orders').doc(order.id).set(order, { merge: true });
  } catch (err) {
    console.warn('[DigitalBooks] Firestore sync failed:', (err as any)?.message || err);
  }
}

function getTokenSecret(): string {
  return (
    process.env.BOOK_ORDER_TOKEN_SECRET ||
    process.env.RAZORPAY_KEY_SECRET ||
    process.env.ADMIN_SECRET ||
    'astra-digital-book-secret-change-me'
  );
}

export function signDigitalAccessToken(orderId: string): string {
  return crypto
    .createHmac('sha256', getTokenSecret())
    .update(`digital-book:${orderId}`)
    .digest('hex');
}

export function verifyDigitalAccessToken(orderId: string, token: string): boolean {
  if (!orderId || !token) return false;
  const expected = signDigitalAccessToken(orderId);
  const a = Buffer.from(expected, 'utf-8');
  const b = Buffer.from(String(token), 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getDigitalPdfPath(sku: DigitalBookSku): string | null {
  const ed = DIGITAL_BOOK_EDITIONS.find((e) => e.sku === sku);
  if (!ed) return null;
  const fullPath = path.join(DIGITAL_BOOKS_DIR, ed.pdfFilename);
  return fs.existsSync(fullPath) ? fullPath : null;
}
