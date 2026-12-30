import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Linking,
  Alert,
  Platform,
  Image,
  useWindowDimensions,
} from 'react-native';
import QRCode from 'qrcode';
import { Copy, Check, ExternalLink, ShieldCheck, IndianRupee, Tag, X } from 'lucide-react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { API_BASE_URL } from '@/config/api';
import { canInitiateCheckout } from '@/config/checkout-policy';
import { auth } from '@/services/firebaseConfig';
import Modal from './Modal';
import Button from './Button';

export interface UpiPaymentParams {
  uid?: string;
  planId: string;
  planName?: string;
  amountInRupees: number;
  couponCode?: string;
  subject?: string;
  userEmail?: string;
  userPhone?: string;
}

export interface UpiPaymentResult {
  submitted: boolean;
  cancelled?: boolean;
  message?: string;
}

type Resolver = (res: UpiPaymentResult) => void;
let activeHandler: ((params: UpiPaymentParams, resolve: Resolver) => void) | null = null;

export function requestUpiPaymentModal(params: UpiPaymentParams): Promise<UpiPaymentResult> {
  if (!canInitiateCheckout()) {
    return Promise.resolve({
      submitted: false,
      cancelled: true,
      message: 'In-app checkout is disabled in this distribution build.',
    });
  }
  return new Promise((resolve) => {
    if (activeHandler) {
      activeHandler(params, resolve);
    } else {
      resolve({ submitted: false, cancelled: true });
    }
  });
}

export default function UpiPaymentModal() {
  const { colors, radii } = useChalkboardTheme();
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width >= 700;
  const [visible, setVisible] = useState(false);
  const [params, setParams] = useState<UpiPaymentParams | null>(null);
  const [upiId, setUpiId] = useState<string>(process.env.EXPO_PUBLIC_UPI_ID || '');
  const [payeeName, setPayeeName] = useState<string>('Astra Exam AI');
  const [utr, setUtr] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resolver, setResolver] = useState<Resolver | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [showCouponBox, setShowCouponBox] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    finalAmount: number;
    isFree: boolean;
    description?: string;
  } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  useEffect(() => {
    activeHandler = (p, res) => {
      setParams(p);
      setUtr('');
      setError(null);
      setSubmittedMsg(null);
      setCopied(false);
      setShowCouponBox(false);
      setCouponInput('');
      setAppliedCoupon(null);
      setCouponLoading(false);
      setCouponError(null);
      setResolver(() => res);
      setVisible(true);

      fetch(`${API_BASE_URL}/payment/upi-config`)
        .then((r) => r.json())
        .then((d) => {
          if (d?.upiId) setUpiId(d.upiId);
          if (d?.payeeName) setPayeeName(d.payeeName);
        })
        .catch(() => {});
    };
    return () => {
      activeHandler = null;
    };
  }, []);

  const handleClose = () => {
    setVisible(false);
    if (resolver) {
      resolver(
        submittedMsg
          ? { submitted: true, message: submittedMsg }
          : { submitted: false, cancelled: true }
      );
      setResolver(null);
    }
  };

  const handleCopyUpi = async () => {
    if (!upiId) return;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(upiId);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const effectiveAmount = appliedCoupon ? appliedCoupon.finalAmount : (params?.amountInRupees ?? 299);
  const effectiveCouponCode = appliedCoupon ? appliedCoupon.code : params?.couponCode;
  const isFreeCoupon = Boolean(appliedCoupon?.isFree || effectiveAmount <= 0);

  const buildUpiUrl = () => {
    if (!upiId || !params || effectiveAmount <= 0) return null;
    const note = encodeURIComponent(`Astra Exam AI ${params.planId}`);
    return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
      payeeName
    )}&am=${effectiveAmount}&cu=INR&tn=${note}`;
  };

  useEffect(() => {
    if (!visible || !upiId || !params || isFreeCoupon) {
      setQrDataUrl(null);
      return;
    }
    const url = buildUpiUrl();
    if (!url) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(url, { width: 200, margin: 2 })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isDesktop, visible, upiId, payeeName, effectiveAmount, params?.planId, isFreeCoupon]);

  const handleOpenUpiApp = () => {
    const url = buildUpiUrl();
    if (!url || !params) {
      Alert.alert('UPI ID Pending', 'Merchant UPI ID is not configured yet.');
      return;
    }
    Linking.openURL(url).catch(() => {
      Alert.alert('UPI App', `Pay ₹${effectiveAmount} to UPI ID: ${upiId}`);
    });
  };

  const handleApplyCoupon = async () => {
    if (!params) return;
    const code = couponInput.trim();
    if (!code) {
      setCouponError('Please enter a coupon code.');
      return;
    }
    try {
      setCouponLoading(true);
      setCouponError(null);
      const res = await fetch(`${API_BASE_URL}/payment/validate-coupon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          plan_id: params.planId,
          amount: params.amountInRupees,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.valid) {
        setAppliedCoupon({
          code: data.code,
          finalAmount: Number(data.finalAmount ?? 0),
          isFree: Boolean(data.isFree),
          description: data.description,
        });
        setCouponError(null);
        setError(null);
      } else {
        setAppliedCoupon(null);
        setCouponError(data.error || 'Invalid or expired coupon code.');
      }
    } catch {
      setCouponError('Could not validate coupon. Please try again.');
    } finally {
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError(null);
    setShowCouponBox(false);
  };

  const handleRedeemFreeCoupon = async () => {
    if (!params || !effectiveCouponCode) return;
    try {
      setSubmitting(true);
      setError(null);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) headers.Authorization = `Bearer ${idToken}`;

      const res = await fetch(`${API_BASE_URL}/payment/redeem-coupon`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          code: effectiveCouponCode,
          uid: params.uid || auth.currentUser?.uid,
          customer_email: params.userEmail || auth.currentUser?.email || '',
          customer_phone: params.userPhone || '',
          plan_id: params.planId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to redeem coupon code.');
      }
      const msg =
        data.message ||
        `Coupon '${effectiveCouponCode}' applied! Your pass is now active.`;
      setSubmittedMsg(msg);
      if (resolver) {
        resolver({ submitted: true, message: msg });
        setResolver(null);
      }
    } catch (e: any) {
      setError(e?.message || 'Could not redeem coupon.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitUtr = async () => {
    if (!params) return;
    const cleanUtr = utr.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanUtr.length < 8) {
      setError('Please enter your 12-digit UPI UTR / Reference Number.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) headers.Authorization = `Bearer ${idToken}`;

      const res = await fetch(`${API_BASE_URL}/payment/manual-claim`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          uid: params.uid || auth.currentUser?.uid,
          utr: cleanUtr,
          plan_id: params.planId,
          coupon_code: effectiveCouponCode,
          subject: params.subject,
          customer_email: params.userEmail || auth.currentUser?.email,
          customer_phone: params.userPhone,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit UTR. Please check and retry.');
      }

      const msg =
        data.message ||
        'UTR submitted! Your pass will be activated shortly after verification.';
      setSubmittedMsg(msg);
      if (resolver) {
        resolver({ submitted: true, message: msg });
        setResolver(null);
      }
    } catch (e: any) {
      setError(e?.message || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={handleClose}
      title="Pay via UPI"
      maxWidth={440}
    >
      <View style={styles.body}>
        <View
          style={[
            styles.amountBanner,
            {
              backgroundColor: colors.bg,
              borderColor: colors.accent,
              borderRadius: radii.button,
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, color: colors.muted, fontWeight: '600' }}>
              {params?.planName || 'Astra Exam AI Pass'}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <IndianRupee size={18} color={colors.accent} />
                <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }}>
                  {effectiveAmount}
                </Text>
              </View>
              {appliedCoupon && params && effectiveAmount < params.amountInRupees ? (
                <Text
                  style={{
                    fontSize: 13,
                    color: colors.muted,
                    textDecorationLine: 'line-through',
                  }}
                >
                  ₹{params.amountInRupees}
                </Text>
              ) : null}
            </View>
          </View>
          {effectiveCouponCode ? (
            <View
              style={[
                styles.couponPill,
                { backgroundColor: 'rgba(224, 168, 0, 0.14)', borderColor: colors.accent },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.accent }}>
                {effectiveCouponCode.toUpperCase()}
              </Text>
            </View>
          ) : null}
        </View>

        {!submittedMsg && !params?.couponCode ? (
          <View>
            {appliedCoupon ? (
              <View
                style={[
                  styles.appliedCouponRow,
                  {
                    backgroundColor: colors.bg,
                    borderColor: colors.success,
                    borderRadius: radii.button,
                  },
                ]}
              >
                <Check size={15} color={colors.success} />
                <Text style={{ flex: 1, fontSize: 12.5, color: colors.text, fontWeight: '600' }}>
                  {appliedCoupon.description || `Coupon ${appliedCoupon.code} applied`}
                </Text>
                <TouchableOpacity onPress={handleRemoveCoupon} hitSlop={8}>
                  <X size={15} color={colors.muted} />
                </TouchableOpacity>
              </View>
            ) : showCouponBox ? (
              <View style={{ gap: 6 }}>
                <View style={styles.couponInputRow}>
                  <TextInput
                    style={[
                      styles.couponInput,
                      {
                        backgroundColor: colors.bg,
                        borderColor: couponError ? colors.danger : colors.line,
                        color: colors.text,
                        borderRadius: radii.input,
                      },
                    ]}
                    placeholder="Enter coupon code"
                    placeholderTextColor={colors.muted}
                    value={couponInput}
                    onChangeText={(v) => {
                      setCouponInput(v.toUpperCase());
                      if (couponError) setCouponError(null);
                    }}
                    autoCapitalize="characters"
                    onSubmitEditing={handleApplyCoupon}
                  />
                  <Button
                    title="Apply"
                    variant="secondary"
                    onPress={handleApplyCoupon}
                    loading={couponLoading}
                    disabled={couponLoading || !couponInput.trim()}
                    style={{ height: 42, paddingHorizontal: 16 }}
                  />
                </View>
                {couponError ? (
                  <Text style={{ fontSize: 12, color: colors.danger }}>{couponError}</Text>
                ) : null}
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => setShowCouponBox(true)}
                style={styles.couponToggle}
              >
                <Tag size={13} color={colors.accent} />
                <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.accent }}>
                  Have a coupon code?
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : null}

        {submittedMsg ? (
          <View
            style={[
              styles.successBox,
              {
                backgroundColor: colors.bg,
                borderColor: colors.success,
                borderRadius: radii.button,
              },
            ]}
          >
            <Check size={20} color={colors.success} />
            <Text style={{ flex: 1, fontSize: 13.5, color: colors.text, lineHeight: 19 }}>
              {submittedMsg}
            </Text>
          </View>
        ) : isFreeCoupon ? (
          <>
            <View
              style={[
                styles.successBox,
                {
                  backgroundColor: colors.bg,
                  borderColor: colors.success,
                  borderRadius: radii.button,
                },
              ]}
            >
              <Check size={20} color={colors.success} />
              <Text style={{ flex: 1, fontSize: 13.5, color: colors.text, lineHeight: 19 }}>
                100% discount applied! No UPI payment is required. Tap below to activate your pass immediately.
              </Text>
            </View>
            {error ? (
              <Text style={{ fontSize: 12, color: colors.danger }}>{error}</Text>
            ) : null}
          </>
        ) : (
          <>
            <View
              style={[
                styles.upiCard,
                {
                  backgroundColor: colors.bg,
                  borderColor: colors.line,
                  borderRadius: radii.button,
                },
              ]}
            >
              <Text style={{ fontSize: 12, color: colors.muted, fontWeight: '600' }}>
                1. Pay ₹{effectiveAmount} to UPI ID:
              </Text>
              <View style={styles.upiRow}>
                <Text
                  style={{
                    flex: 1,
                    fontSize: 15,
                    fontWeight: '700',
                    color: upiId ? colors.text : colors.muted,
                  }}
                >
                  {upiId || 'Configure MERCHANT_UPI_ID in server/.env'}
                </Text>
                {upiId ? (
                  <TouchableOpacity
                    onPress={handleCopyUpi}
                    style={[
                      styles.copyBtn,
                      { backgroundColor: colors.surface2, borderColor: colors.line },
                    ]}
                  >
                    {copied ? (
                      <Check size={14} color={colors.success} />
                    ) : (
                      <Copy size={14} color={colors.accent} />
                    )}
                    <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>
                      {copied ? 'Copied' : 'Copy'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {qrDataUrl ? (
                <View style={{ alignItems: 'center', marginTop: 14, gap: 8 }}>
                  <View
                    style={{
                      backgroundColor: '#FFFFFF',
                      padding: 10,
                      borderRadius: 12,
                      alignSelf: 'center',
                    }}
                  >
                    <Image
                      source={{ uri: qrDataUrl }}
                      style={{ width: isDesktop ? 168 : 148, height: isDesktop ? 168 : 148 }}
                      accessibilityLabel="UPI payment QR code"
                    />
                  </View>
                  <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>
                    {isDesktop
                      ? 'Scan with GPay / PhonePe / Paytm'
                      : 'Scan with GPay / PhonePe / Paytm (or screenshot & scan from gallery)'}
                  </Text>
                </View>
              ) : null}

              {!isDesktop && upiId ? (
                <TouchableOpacity
                  onPress={handleOpenUpiApp}
                  style={[
                    styles.upiAppBtn,
                    { backgroundColor: colors.surface2, borderColor: colors.line },
                  ]}
                >
                  <ExternalLink size={14} color={colors.accent} />
                  <Text style={{ fontSize: 13, fontWeight: '600', color: colors.accent }}>
                    Open GPay / PhonePe / Paytm
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.text }}>
                2. Enter 12-digit UPI UTR / Reference Number:
              </Text>
              <TextInput
                style={[
                  styles.utrInput,
                  {
                    backgroundColor: colors.bg,
                    borderColor: error ? colors.danger : colors.line,
                    color: colors.text,
                    borderRadius: radii.input,
                  },
                ]}
                placeholder="e.g. 432198765432"
                placeholderTextColor={colors.muted}
                value={utr}
                onChangeText={(v) => {
                  setUtr(v.toUpperCase());
                  if (error) setError(null);
                }}
                autoCapitalize="characters"
                onSubmitEditing={handleSubmitUtr}
              />
              {error ? (
                <Text style={{ fontSize: 12, color: colors.danger }}>{error}</Text>
              ) : null}
            </View>

            <View style={styles.trustRow}>
              <ShieldCheck size={14} color={colors.success} />
              <Text style={{ fontSize: 12, color: colors.muted, flex: 1 }}>
                Verified by admin from UPI statement for instant pass activation.
              </Text>
            </View>
          </>
        )}

        <View style={styles.actions}>
          <Button
            title={submittedMsg ? 'Done' : 'Cancel'}
            variant={submittedMsg ? 'primary' : 'ghost'}
            onPress={handleClose}
            style={{ flex: 1 }}
          />
          {!submittedMsg ? (
            <Button
              title={isFreeCoupon ? 'Redeem Free Pass' : 'Submit UTR'}
              variant="primary"
              onPress={isFreeCoupon ? handleRedeemFreeCoupon : handleSubmitUtr}
              loading={submitting}
              disabled={submitting}
              style={{ flex: 1.5 }}
            />
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14 },
  amountBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    gap: 12,
  },
  couponPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  upiCard: {
    padding: 14,
    borderWidth: 1,
    gap: 10,
  },
  upiRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  upiAppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  utrInput: {
    borderWidth: 1,
    height: 48,
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderWidth: 1,
  },
  trustRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 2 },
  couponToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  couponInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  couponInput: {
    flex: 1,
    borderWidth: 1,
    height: 42,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  appliedCouponRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
});
