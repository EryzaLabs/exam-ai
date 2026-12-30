import { Platform } from 'react-native';
import { auth } from './firebaseConfig';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5670/api';
const SITE_ORIGIN = 'https://astra.eryzalabs.cloud';

export function resolveBookAssetUrl(assetPath: string | null | undefined): string {
  if (!assetPath) return '';
  if (/^https?:\/\//i.test(assetPath)) return assetPath;
  if (Platform.OS === 'web') return assetPath;
  return `${SITE_ORIGIN}${assetPath.startsWith('/') ? '' : '/'}${assetPath}`;
}

export interface ShippingPinRule {
  prefix: string;
  label: string;
  shippingPaise: number;
}

export interface BookCampaignPublic {
  id: string;
  version: number;
  status: string;
  previewMode: boolean;
  sandboxMode: boolean;
  livePaymentsEnabled: boolean;
  thresholdScope: 'per_edition' | 'combined';
  scopeApproved: boolean;
  termsApproved: boolean;
  bookPricePaise: number;
  depositPaise: number;
  balancePaise: number;
  reservationTarget: number;
  fullyPaidTarget: number;
  reservationDeadlineIst: string | null;
  balanceDeadlineIst: string | null;
  cancellationCutoffIst: string | null;
  shippingCoverage: string | null;
  shippingMode: 'flat' | 'pin_based';
  shippingFlatPaise: number;
  shippingPinRules: ShippingPinRule[];
  refundInitiationWindow: string | null;
  processorArrivalGuidance: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
}

export interface BookEditionPublic {
  sku: 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI';
  slug: 'english' | 'hindi';
  editionCode: 'EN' | 'HI';
  titleEn: string;
  titleHi: string;
  subtitleEn: string;
  subtitleHi: string;
  editionLabelEn: string;
  editionLabelHi: string;
  status: string;
  coverImagePath: string;
  samplePdfUrl: string | null;
  pageCount: number | null;
  deliveryEstimate: string | null;
  counts: {
    paidReservations: number;
    fullyPaidCopies: number;
  };
}

export interface BookCatalogResponse {
  campaign: BookCampaignPublic;
  checkoutAllowed: boolean;
  checkoutBlockedReason: string | null;
  unconfirmedTerms: string[];
  editions: BookEditionPublic[];
}

export function formatPaise(paise: number): string {
  const rupees = (paise || 0) / 100;
  return `₹${Number.isInteger(rupees) ? rupees : rupees.toFixed(2)}`;
}

export function formatIstDate(iso?: string | null): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  try {
    const parts = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).formatToParts(new Date(ms));
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
    const dayPeriod = get('dayPeriod').toLowerCase();
    return `${get('day')} ${get('month')} ${get('year')}, ${get('hour')}:${get('minute')} ${dayPeriod} IST`;
  } catch {
    return iso;
  }
}

async function getOptionalAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    await (auth as any).authStateReady?.().catch(() => {});
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {}
  return headers;
}

export async function fetchBookCatalog(): Promise<BookCatalogResponse> {
  const res = await fetch(`${API_BASE_URL}/books/catalog`);
  if (!res.ok) throw new Error('Failed to load book catalog');
  return res.json();
}

// ============================================================================
// Digital Books (2027 Compact Revision Guides — ₹149 instant PDF download)
// ============================================================================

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
  pageCount: number;
}

export interface DigitalBookCatalogResponse {
  format: 'digital_pdf';
  mrpPaise: number;
  pricePaise: number;
  comboPricePaise: number;
  editions: DigitalBookEdition[];
}

export interface DigitalBookDownloadItem {
  sku: DigitalBookSku;
  slug: 'english' | 'hindi';
  labelEn: string;
  labelHi: string;
  pageCount: number;
  filename: string;
  downloadPath: string;
}

export interface DigitalBookOrderPublic {
  id: string;
  skus: DigitalBookSku[];
  email: string;
  buyerName: string;
  phone: string;
  amountPaise: number;
  currency: 'INR';
  status: 'created' | 'paid' | 'failed';
  paidAt: string | null;
  createdAt: string;
  accessToken: string;
  downloads: DigitalBookDownloadItem[];
}

export async function fetchDigitalCatalog(): Promise<DigitalBookCatalogResponse> {
  const res = await fetch(`${API_BASE_URL}/books/digital/catalog`);
  if (!res.ok) throw new Error('Failed to load digital books catalog');
  return res.json();
}

export async function createDigitalBookOrder(payload: {
  skus: DigitalBookSku[];
  buyerName: string;
  email: string;
  phone: string;
}): Promise<{
  orderId: string;
  keyId: string;
  amountPaise: number;
  currency: 'INR';
  digitalOrder: DigitalBookOrderPublic;
  accessToken: string;
}> {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/digital/create-order`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to create order');
  return data;
}

export async function verifyDigitalBookPayment(payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{ ok: boolean; order: DigitalBookOrderPublic }> {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/digital/verify-payment`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Payment verification failed');
  return data;
}

export async function fetchMyDigitalOrders(params?: {
  id?: string;
  token?: string;
}): Promise<{ orders: DigitalBookOrderPublic[] }> {
  const headers = await getOptionalAuthHeaders();
  const qs = new URLSearchParams();
  if (params?.id) qs.set('id', params.id);
  if (params?.token) qs.set('token', params.token);
  const url = `${API_BASE_URL}/books/digital/my-orders${qs.toString() ? `?${qs.toString()}` : ''}`;
  const res = await fetch(url, { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load orders');
  return data;
}

export function getDigitalDownloadUrl(downloadPath: string): string {
  return `${API_BASE_URL}${downloadPath.startsWith('/') ? downloadPath : `/${downloadPath}`}`;
}

export async function fetchShippingQuote(pinCode: string): Promise<{
  pinCode: string;
  shippingPaise: number;
  shippingCoverage: string | null;
  shippingMode: 'flat' | 'pin_based';
  eligibleForDec20Delivery?: boolean;
}> {
  const res = await fetch(
    `${API_BASE_URL}/books/shipping-quote?pinCode=${encodeURIComponent(pinCode)}`
  );
  if (!res.ok) throw new Error('Failed to fetch shipping quote');
  return res.json();
}

export async function validateBookCoupon(couponCode: string): Promise<{
  valid: boolean;
  code: string;
  finalAmountPaise: number;
  isFree?: boolean;
  description: string;
}> {
  const res = await fetch(`${API_BASE_URL}/books/validate-coupon`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ couponCode }),
  });
  const data = await res.json();
  if (!res.ok || !data.valid) throw new Error(data.error || 'Invalid coupon code');
  return data;
}

export async function createBookReservation(payload: {
  sku?: 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI';
  quantity?: number;
  items?: Array<{ sku: 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI'; quantity: number }>;
  email: string;
  emailVerified: boolean;
  buyerName: string;
  phone: string;
  shippingAddress: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pinCode: string;
  };
  termsAccepted: boolean;
  couponCode?: string;
}) {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/reservations`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to create reservation');
  return data;
}

export async function createBookBalanceOrder(reservationId: string, token?: string) {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/reservations/${encodeURIComponent(reservationId)}/balance-order`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ token }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to create balance order');
  return data;
}

export async function verifyBookPayment(payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/payments/verify`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.error || 'Payment verification failed');
  return data;
}

export async function fetchMyBookOrders() {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/orders`, { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load orders');
  return data.orders || [];
}

export async function fetchBookOrderById(id: string, token?: string) {
  const headers = await getOptionalAuthHeaders();
  const qs = token ? `?token=${encodeURIComponent(token)}` : '';
  const res = await fetch(`${API_BASE_URL}/books/orders/${encodeURIComponent(id)}${qs}`, {
    headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load order');
  return data.order;
}

export async function cancelBookOrder(id: string, token?: string) {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/orders/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ token }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to cancel reservation');
  return data;
}

export async function fetchAdminBookDashboard() {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/admin/dashboard`, { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Admin access required');
  return data;
}

export async function updateAdminBookCampaign(patch: Record<string, any>) {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/admin/campaign`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to update campaign');
  return data;
}

export async function confirmEditionPrinting(sku: string, deliveryEstimate?: string) {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/admin/editions/${encodeURIComponent(sku)}/confirm-printing`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ confirmReconciled: true, deliveryEstimate }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to confirm printing');
  return data;
}

export async function cancelAdminPrintRun(scope: 'ALL' | 'ASTRA-PRINCIPAL-EN' | 'ASTRA-PRINCIPAL-HI', reason: string) {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/admin/cancel-run`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ scope, reason }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to cancel print run');
  return data;
}

export async function dispatchBookReservation(id: string, courierName: string, trackingNumber: string) {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/admin/reservations/${encodeURIComponent(id)}/dispatch`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ courierName, trackingNumber }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to mark dispatched');
  return data;
}

export async function retryBookRefund(refundId: string) {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/admin/refunds/${encodeURIComponent(refundId)}/retry`, {
    method: 'POST',
    headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to retry refund');
  return data;
}

export async function triggerBookReconcile() {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`${API_BASE_URL}/books/admin/reconcile`, {
    method: 'POST',
    headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Reconciliation failed');
  return data;
}

export function getAdminFulfillmentCsvUrl() {
  return `${API_BASE_URL}/books/admin/fulfillment-export`;
}
