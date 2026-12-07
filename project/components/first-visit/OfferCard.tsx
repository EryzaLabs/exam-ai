import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Alert,
} from 'react-native';
import { Check, ShieldCheck, Zap, ArrowRight, Tag, X, AlertCircle } from 'lucide-react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { initiatePayment } from '@/utils/cashfree';
import { useAuth } from '@/context/auth-context';
import { auth } from '@/services/firebaseConfig';
import { AstraLogo } from '@/components/chalkboard';
import { requestCommunityPrompt } from '@/components/chalkboard/CommunityPromptModal';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/api';

export interface OfferCardProps {
  cardHeading?: string; // "Get the full series" or "Keep going with the full series"
  seriesName: string;
  description: string;
  originalPrice: number;
  currentPrice: number;
  planId: string;
  features: string[];
  isUnlocked?: boolean;
  onSuccessPurchase?: () => void;
  onPressUnlock?: () => void;
  ctaLabel?: string;
}

export default function OfferCard({
  cardHeading = 'Get the full series',
  seriesName,
  description,
  originalPrice,
  currentPrice,
  planId,
  features,
  isUnlocked = false,
  onSuccessPurchase,
  onPressUnlock,
  ctaLabel,
}: OfferCardProps) {
  const { colors, typography, radii } = useChalkboardTheme();
  const { user, requireAuth } = useAuth();
  const [loading, setLoading] = useState(false);
  const [showCoupon, setShowCoupon] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    finalAmount: number;
    isFree: boolean;
    description?: string;
  } | null>(null);

  const effectivePrice = appliedCoupon ? appliedCoupon.finalAmount : currentPrice;

  const handleApplyCoupon = async () => {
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
          plan_id: planId,
          amount: currentPrice,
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

  const handleUnlock = async () => {
    if (isUnlocked) return;
    if (onPressUnlock) {
      onPressUnlock();
      return;
    }
    if (!user) {
      requireAuth(() => {}, {
        title: 'Sign in to purchase',
        subtitle: `Log in or create an account so your ${seriesName} pass is linked to your profile.`,
        feature: seriesName,
      });
      return;
    }

    if (appliedCoupon?.isFree || effectivePrice <= 0) {
      setLoading(true);
      setStatusBanner(null);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const idToken = await auth.currentUser?.getIdToken().catch(() => null);
        if (idToken) headers.Authorization = `Bearer ${idToken}`;
        const res = await fetch(`${API_BASE_URL}/payment/redeem-coupon`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            code: appliedCoupon?.code,
            uid: user.uid,
            customer_email: user.email || '',
            plan_id: planId,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
          setStatusBanner({
            type: 'success',
            text: data.message || 'Pass activated! You now have full access.',
          });
          if (onSuccessPurchase) onSuccessPurchase();
          setTimeout(() => requestCommunityPrompt({ reason: 'purchase' }), 450);
        } else {
          setStatusBanner({
            type: 'error',
            text: data.error || 'Failed to redeem coupon.',
          });
        }
      } catch (e: any) {
        setStatusBanner({
          type: 'error',
          text: e?.message || 'Failed to redeem coupon.',
        });
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    setStatusBanner(null);

    try {
      await initiatePayment(
        () => {
          setLoading(false);
          setStatusBanner({
            type: 'success',
            text: 'Payment successful! Your series pass is now active.',
          });
          if (onSuccessPurchase) onSuccessPurchase();
          setTimeout(() => requestCommunityPrompt({ reason: 'purchase' }), 450);
        },
        (errorMsg) => {
          setLoading(false);
          const isCancelled = /cancel/i.test(errorMsg || '');
          if (isCancelled) {
            setStatusBanner({
              type: 'info',
              text: 'Checkout closed. You can complete your purchase anytime.',
            });
            return;
          }
          console.error('Payment failed:', errorMsg);
          setStatusBanner({
            type: 'error',
            text: errorMsg || 'Payment could not be completed. Please try again.',
          });
        },
        {
          userId: user?.uid,
          userName: user?.displayName || (user?.email ? user.email.split('@')[0] : 'Aspirant'),
          userEmail: user?.email || '',
          amountInRupees: effectivePrice,
          couponCode: appliedCoupon?.code,
          planId: planId,
        }
      );
    } catch (err: any) {
      console.error('Checkout error:', err);
    } finally {
      setLoading(false);
    }
  };

  const discountPercent =
    originalPrice > currentPrice
      ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
      : null;

  return (
    <View style={styles.container}>
      <View style={styles.headerArea}>
        <Text
          style={[
            styles.cardHeading,
            {
              color: colors.text,
              fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
            },
          ]}
        >
          {cardHeading}
        </Text>
      </View>

      <View
        style={[
          styles.offerBox,
          {
            backgroundColor: colors.surface,
            borderColor: colors.accent,
            borderRadius: radii.card,
          },
        ]}
      >
        <View style={{ marginBottom: 14, alignItems: 'flex-start' }}>
          <AstraLogo variant="full" height={26} />
        </View>

        <View style={styles.topBadgeRow}>
          <View style={[styles.badgePill, { backgroundColor: colors.surface2, borderColor: colors.line }]}>
            <Zap size={12} color={colors.accent} />
            <Text style={[styles.badgePillText, { color: colors.text }]}>
              ONE-TIME PAYMENT
            </Text>
          </View>
          {discountPercent ? (
            <View style={[styles.discountBadge, { backgroundColor: colors.dangerBg, borderColor: colors.danger }]}>
              <Text style={[styles.discountText, { color: colors.danger }]}>
                {discountPercent}% OFF
              </Text>
            </View>
          ) : null}
        </View>

        <Text
          style={[
            styles.seriesTitle,
            {
              color: colors.text,
              fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
            },
          ]}
        >
          {seriesName}
        </Text>

        <Text style={[styles.description, { color: colors.muted }]}>
          {description}
        </Text>

        {/* Pricing block */}
        <View style={styles.priceContainer}>
          <View style={styles.priceRow}>
            {(originalPrice > effectivePrice || (appliedCoupon && currentPrice > effectivePrice)) && (
              <Text style={[styles.strikePrice, { color: colors.muted }]}>
                ₹{appliedCoupon && currentPrice > effectivePrice ? currentPrice : originalPrice}
              </Text>
            )}
            <Text style={[styles.mainPrice, { color: colors.text }]}>
              ₹{effectivePrice}
            </Text>
            <Text style={[styles.priceNote, { color: colors.muted }]}>
              · One-time payment
            </Text>
          </View>
        </View>

        {/* What's included checklist */}
        <View style={[styles.checklistSection, { borderTopColor: colors.line }]}>
          <Text style={[styles.checklistHeading, { color: colors.text }]}>
            What's included in this pass:
          </Text>

          <View style={styles.checklist}>
            {features.map((item, index) => (
              <View key={index} style={styles.checkItem}>
                <View style={[styles.checkCircle, { backgroundColor: colors.successBg }]}>
                  <Check size={13} color={colors.success} />
                </View>
                <Text style={[styles.checkText, { color: colors.text }]}>
                  {item}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Coupon Code Section */}
        {!isUnlocked && (
          <View style={{ marginBottom: 14 }}>
            {appliedCoupon ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  borderWidth: 1,
                  borderColor: colors.success,
                  backgroundColor: colors.successBg,
                  borderRadius: radii.button,
                }}
              >
                <Check size={15} color={colors.success} />
                <Text style={{ flex: 1, fontSize: 12.5, fontWeight: '600', color: colors.text }}>
                  {appliedCoupon.description || `Coupon ${appliedCoupon.code} applied`}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setAppliedCoupon(null);
                    setCouponInput('');
                    setCouponError(null);
                    setShowCoupon(false);
                  }}
                  hitSlop={8}
                >
                  <X size={15} color={colors.muted} />
                </TouchableOpacity>
              </View>
            ) : showCoupon ? (
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TextInput
                    style={{
                      flex: 1,
                      borderWidth: 1,
                      borderColor: couponError ? colors.danger : colors.line,
                      backgroundColor: colors.bg,
                      color: colors.text,
                      borderRadius: radii.button,
                      height: 40,
                      paddingHorizontal: 12,
                      fontSize: 13.5,
                      fontWeight: '600',
                    }}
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
                  <TouchableOpacity
                    style={{
                      height: 40,
                      paddingHorizontal: 16,
                      borderRadius: radii.button,
                      backgroundColor: colors.surface2,
                      borderWidth: 1,
                      borderColor: colors.line,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: !couponInput.trim() || couponLoading ? 0.6 : 1,
                    }}
                    onPress={handleApplyCoupon}
                    disabled={!couponInput.trim() || couponLoading}
                  >
                    {couponLoading ? (
                      <ActivityIndicator size="small" color={colors.text} />
                    ) : (
                      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                        Apply
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
                {couponError ? (
                  <Text style={{ fontSize: 12, color: colors.danger }}>{couponError}</Text>
                ) : null}
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => setShowCoupon(true)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
              >
                <Tag size={13} color={colors.accent} />
                <Text style={{ fontSize: 13, fontWeight: '600', color: colors.accent }}>
                  Have a coupon code?
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Inline Payment Status Banner */}
        {statusBanner && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 12,
              paddingVertical: 10,
              marginBottom: 14,
              borderWidth: 1,
              borderRadius: radii.button,
              borderColor:
                statusBanner.type === 'success'
                  ? colors.success
                  : statusBanner.type === 'error'
                  ? colors.danger
                  : colors.line,
              backgroundColor:
                statusBanner.type === 'success'
                  ? colors.successBg
                  : statusBanner.type === 'error'
                  ? colors.dangerBg
                  : colors.surface2,
            }}
          >
            {statusBanner.type === 'success' ? (
              <Check size={15} color={colors.success} />
            ) : (
              <AlertCircle
                size={15}
                color={statusBanner.type === 'error' ? colors.danger : colors.muted}
              />
            )}
            <Text
              style={{
                flex: 1,
                fontSize: 12.5,
                fontWeight: '600',
                color: statusBanner.type === 'error' ? colors.danger : colors.text,
              }}
            >
              {statusBanner.text}
            </Text>
            <TouchableOpacity onPress={() => setStatusBanner(null)} hitSlop={8}>
              <X size={14} color={colors.muted} />
            </TouchableOpacity>
          </View>
        )}

        {/* CTA Button */}
        {isUnlocked ? (
          <View
            style={[
              styles.unlockedBox,
              { backgroundColor: colors.successBg, borderColor: colors.success, borderRadius: radii.button },
            ]}
          >
            <Check size={16} color={colors.success} />
            <Text style={[styles.unlockedText, { color: colors.success }]}>
              You already own this series pass
            </Text>
          </View>
        ) : (
          <TouchableOpacity
            style={[
              styles.unlockButton,
              {
                backgroundColor: colors.accent,
                borderRadius: radii.button,
              },
            ]}
            onPress={handleUnlock}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <>
                <Text style={[styles.unlockButtonText, { color: colors.white }]}>
                  {ctaLabel
                    ? ctaLabel
                    : effectivePrice <= 0
                    ? 'Redeem Free Pass'
                    : `Unlock full series • ₹${effectivePrice}`}
                </Text>
                <ArrowRight size={16} color={colors.white} />
              </>
            )}
          </TouchableOpacity>
        )}

        <View style={styles.guaranteeRow}>
          <ShieldCheck size={14} color={colors.muted} />
          <Text style={[styles.guaranteeText, { color: colors.muted }]}>
            Instant unlock · Official syllabus · Full CBT test engine
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 40,
  },
  headerArea: {
    marginBottom: 16,
  },
  cardHeading: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  offerBox: {
    borderWidth: 2,
    padding: 24,
  },
  topBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
    borderWidth: 1,
  },
  badgePillText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  discountBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
    borderWidth: 1,
  },
  discountText: {
    fontSize: 11,
    fontWeight: '700',
  },
  seriesTitle: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 8,
    letterSpacing: -0.2,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
  },
  priceContainer: {
    marginBottom: 20,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  strikePrice: {
    fontSize: 18,
    textDecorationLine: 'line-through',
    fontWeight: '500',
  },
  mainPrice: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  priceNote: {
    fontSize: 14,
    fontWeight: '500',
  },
  checklistSection: {
    paddingTop: 18,
    borderTopWidth: 1,
    marginBottom: 24,
  },
  checklistHeading: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 12,
  },
  checklist: {
    gap: 10,
  },
  checkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkText: {
    fontSize: 14,
    lineHeight: 20,
    flex: 1,
  },
  unlockButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    paddingHorizontal: 24,
    minHeight: 50,
  },
  unlockButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
  unlockedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    paddingVertical: 14,
  },
  unlockedText: {
    fontSize: 14,
    fontWeight: '700',
  },
  guaranteeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 14,
  },
  guaranteeText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
