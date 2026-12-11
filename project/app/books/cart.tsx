import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Image,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, CheckSquare, Lock, Minus, Plus, ShoppingCart, Square, Trash2 } from 'lucide-react-native';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Pill from '@/components/chalkboard/Pill';
import Button from '@/components/chalkboard/Button';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { useLanguage } from '@/context/language-context';
import { useAuth } from '@/context/auth-context';
import { useBookCart } from '@/services/book-cart';
import {
  BookCatalogResponse,
  createBookReservation,
  fetchBookCatalog,
  formatPaise,
  validateBookCoupon,
  verifyBookPayment,
} from '@/services/book-service';

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return Promise.resolve(false);
  if ((window as any).Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export default function BookCartScreen() {
  const { colors, typography } = useChalkboardTheme();
  const { t, isHindi } = useLanguage();
  const { user } = useAuth();
  const { items, totalCopies, setQuantity, clearCart } = useBookCart();
  const { width } = useWindowDimensions();
  const isNarrowPhone = width < 520;

  const [loading, setLoading] = useState(true);
  const [catalog, setCatalog] = useState<BookCatalogResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [buyerName, setBuyerName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; finalAmountPaise: number; isFree?: boolean; description: string } | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user?.displayName && !buyerName) setBuyerName(user.displayName);
  }, [user?.displayName]);

  useEffect(() => {
    fetchBookCatalog()
      .then((res) => setCatalog(res))
      .catch((err) => setError(err?.message || 'Failed to load catalog'))
      .finally(() => setLoading(false));
  }, []);

  const campaign = catalog?.campaign;
  const editions = catalog?.editions || [];

  const totalBookPricePaise = (campaign?.bookPricePaise || 59900) * totalCopies;
  const baseDepositPaise = (campaign?.depositPaise || 14900) * totalCopies;
  const totalBalancePaise = (campaign?.balancePaise || 45000) * totalCopies;
  const effectiveDepositPaise = appliedCoupon ? appliedCoupon.finalAmountPaise : baseDepositPaise;

  const handleCheckout = async () => {
    if (!campaign || items.length === 0) return;
    setError(null);
    if (!termsAccepted) {
      setError(t('Please acknowledge the preorder terms before continuing.', 'आगे बढ़ने से पहले प्रीऑर्डर शर्तें स्वीकार करें।'));
      return;
    }
    try {
      setSubmitting(true);
      const orderResp = await createBookReservation({
        items,
        email: user?.email || '',
        emailVerified: true,
        buyerName: buyerName.trim(),
        phone: phone.trim(),
        shippingAddress: {
          line1: line1.trim(),
          line2: line2.trim(),
          city: city.trim(),
          state: stateName.trim(),
          pinCode: pinCode.trim(),
        },
        termsAccepted: true,
        ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
      });

      const guestToken = orderResp.guestAccessToken;
      const reservationId = orderResp.reservation?.id;

      if (orderResp.isFree || orderResp.amountPaise === 0) {
        await clearCart();
        router.replace(`/books/order?id=${encodeURIComponent(reservationId)}&token=${encodeURIComponent(guestToken)}` as any);
        return;
      }

      const scriptOk = await loadRazorpayCheckoutScript();
      if (!scriptOk || !(window as any).Razorpay) {
        router.push(`/books/order?id=${encodeURIComponent(reservationId)}&token=${encodeURIComponent(guestToken)}` as any);
        return;
      }

      const rzp = new (window as any).Razorpay({
        key: orderResp.keyId,
        amount: orderResp.amountPaise,
        currency: orderResp.currency,
        name: 'Astra Exam AI Books',
        description: `Preorder (${totalCopies} ${totalCopies === 1 ? 'copy' : 'copies'})`,
        order_id: orderResp.orderId,
        prefill: { name: buyerName.trim(), email: user?.email || '', contact: phone.trim() },
        handler: async (resp: any) => {
          await verifyBookPayment({
            razorpay_order_id: resp.razorpay_order_id,
            razorpay_payment_id: resp.razorpay_payment_id,
            razorpay_signature: resp.razorpay_signature,
          });
          await clearCart();
          router.replace(`/books/order?id=${encodeURIComponent(reservationId)}&token=${encodeURIComponent(guestToken)}` as any);
        },
      });
      rzp.open();
    } catch (err: any) {
      setError(err?.message || 'Failed to place preorder');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell maxWidth={900}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <TouchableOpacity onPress={() => router.push('/books' as any)} style={styles.backRow}>
          <ArrowLeft size={16} color={colors.muted} />
          <Text style={{ color: colors.muted, fontSize: 13.5, fontWeight: '600' }}>
            {t('Back to Books', 'पुस्तकों पर वापस जाएं')}
          </Text>
        </TouchableOpacity>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <ShoppingCart size={22} color={colors.accent} />
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text, fontFamily: typography.headingFamily }]}>
            {t(`Book Preorder Cart (${totalCopies})`, `प्रीऑर्डर कार्ट (${totalCopies})`)}
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={colors.accent} style={{ marginTop: 30 }} />
        ) : items.length === 0 ? (
          <Card style={{ gap: 12, alignItems: 'flex-start' }}>
            <Text style={{ color: colors.muted, fontSize: 14.5 }}>
              {t('Your book preorder cart is empty.', 'आपका पुस्तक प्रीऑर्डर कार्ट खाली है।')}
            </Text>
            <Button title={t('Browse Books', 'पुस्तकें देखें')} variant="primary" onPress={() => router.push('/books' as any)} />
          </Card>
        ) : (
          <View style={{ gap: 16 }}>
            {/* Cart Items */}
            <Card style={{ gap: 12 }}>
              {items.map((item) => {
                const ed = editions.find((e) => e.sku === item.sku);
                if (!ed || !campaign) return null;
                return (
                  <View key={item.sku} style={[styles.itemRow, { borderBottomColor: colors.line }]}>
                    <Image source={{ uri: ed.coverImagePath }} style={styles.thumb} resizeMode="contain" />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Pill label="PREORDER ONLY / केवल प्रीऑर्डर" variant="accent" />
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>
                        {ed.slug === 'english' ? ed.titleEn : ed.titleHi}
                      </Text>
                      <Text style={{ color: colors.muted, fontSize: 12.5 }}>
                        {item.sku} • {formatPaise(campaign.depositPaise)} × {item.quantity} ={' '}
                        <Text style={{ color: colors.text, fontWeight: '700' }}>
                          {formatPaise(campaign.depositPaise * item.quantity)} {t('today', 'आज')}
                        </Text>
                      </Text>
                      <View style={styles.qtyRow}>
                        <TouchableOpacity
                          onPress={() => setQuantity(item.sku, item.quantity - 1)}
                          style={[styles.qtyBtn, { borderColor: colors.line, backgroundColor: colors.surface2 }]}
                        >
                          <Minus size={14} color={colors.text} />
                        </TouchableOpacity>
                        <Text style={{ color: colors.text, fontWeight: '800', minWidth: 24, textAlign: 'center' }}>
                          {item.quantity}
                        </Text>
                        <TouchableOpacity
                          onPress={() => setQuantity(item.sku, item.quantity + 1)}
                          style={[styles.qtyBtn, { borderColor: colors.line, backgroundColor: colors.surface2 }]}
                        >
                          <Plus size={14} color={colors.text} />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setQuantity(item.sku, 0)} style={{ marginLeft: 10 }}>
                          <Trash2 size={16} color={colors.danger} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })}

              <View style={[styles.summaryBox, { backgroundColor: colors.surface2, borderColor: colors.line }]}>
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>
                  {t('Total Book Cost (shipping included):', 'कुल पुस्तक मूल्य (शिपिंग शामिल):')}{' '}
                  {formatPaise(totalBookPricePaise)}
                </Text>
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700', marginTop: 4 }}>
                  {t('Preorder Token Due Today:', 'आज देय प्रीऑर्डर टोकन:')}{' '}
                  {formatPaise(effectiveDepositPaise)}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>
                  {t('Remaining Due Later (only if campaign advances):', 'बाद में देय शेष राशि (केवल अभियान आगे बढ़ने पर):')}{' '}
                  {formatPaise(totalBalancePaise)}
                </Text>
              </View>
            </Card>

            {/* Checkout / Auth Gate */}
            <Card style={{ gap: 10 }}>
              {!user ? (
                <View style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Lock size={18} color={colors.accent} />
                    <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>
                      {t('Sign in required to place a preorder', 'प्रीऑर्डर करने के लिए साइन इन आवश्यक है')}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Button title={t('Sign In', 'साइन इन करें')} variant="primary" size="sm" onPress={() => router.push('/login' as any)} />
                    <Button title={t('Create Account', 'नया खाता बनाएं')} variant="secondary" size="sm" onPress={() => router.push('/signup' as any)} />
                  </View>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  <Text accessibilityRole="header" style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>
                    {t('Delivery & Payment Details', 'डिलीवरी और भुगतान विवरण')}
                  </Text>
                  <Text nativeID="cart-lbl-name" style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{t('Full Name', 'पूरा नाम')}</Text>
                  <TextInput value={buyerName} onChangeText={setBuyerName} accessibilityLabel={t('Full Name', 'पूरा नाम')} accessibilityLabelledBy="cart-lbl-name" placeholder={t('Full Name', 'पूरा नाम')} placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                  <Text nativeID="cart-lbl-phone" style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{t('Phone Number', 'फ़ोन नंबर')}</Text>
                  <TextInput value={phone} onChangeText={setPhone} accessibilityLabel={t('Phone Number', 'फ़ोन नंबर')} accessibilityLabelledBy="cart-lbl-phone" keyboardType="phone-pad" placeholder="10-digit mobile number" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                  <Text nativeID="cart-lbl-line1" style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{t('Shipping Address Line 1', 'डिलीवरी पता पंक्ति 1')}</Text>
                  <TextInput value={line1} onChangeText={setLine1} accessibilityLabel={t('Shipping Address Line 1', 'डिलीवरी पता पंक्ति 1')} accessibilityLabelledBy="cart-lbl-line1" placeholder={t('Shipping Address Line 1', 'डिलीवरी पता पंक्ति 1')} placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                  <Text nativeID="cart-lbl-line2" style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{t('Address Line 2 (Optional)', 'पता पंक्ति 2 (वैकल्पिक)')}</Text>
                  <TextInput value={line2} onChangeText={setLine2} accessibilityLabel={t('Address Line 2 (Optional)', 'पता पंक्ति 2 (वैकल्पिक)')} accessibilityLabelledBy="cart-lbl-line2" placeholder={t('Address Line 2 (Optional)', 'पता पंक्ति 2 (वैकल्पिक)')} placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                  <View style={{ flexDirection: isNarrowPhone ? 'column' : 'row', gap: 8 }}>
                    <View style={isNarrowPhone ? { width: '100%' } : { flex: 1 }}>
                      <Text nativeID="cart-lbl-city" style={{ color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: 4 }}>{t('City', 'शहर')}</Text>
                      <TextInput value={city} onChangeText={setCity} accessibilityLabel={t('City', 'शहर')} accessibilityLabelledBy="cart-lbl-city" placeholder={t('City', 'शहर')} placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                    </View>
                    <View style={isNarrowPhone ? { width: '100%' } : { flex: 1 }}>
                      <Text nativeID="cart-lbl-state" style={{ color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: 4 }}>{t('State', 'राज्य')}</Text>
                      <TextInput value={stateName} onChangeText={setStateName} accessibilityLabel={t('State', 'राज्य')} accessibilityLabelledBy="cart-lbl-state" placeholder={t('State', 'राज्य')} placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                    </View>
                    <View style={isNarrowPhone ? { width: '100%' } : { width: 120 }}>
                      <Text nativeID="cart-lbl-pin" style={{ color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: 4 }}>{t('PIN Code', 'पिन कोड')}</Text>
                      <TextInput value={pinCode} onChangeText={setPinCode} accessibilityLabel={t('PIN Code', 'पिन कोड')} accessibilityLabelledBy="cart-lbl-pin" keyboardType="number-pad" maxLength={6} placeholder="110001" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 4 }}>
                    <TextInput
                      value={couponInput}
                      onChangeText={setCouponInput}
                      autoCapitalize="characters"
                      placeholder={t('Coupon code (optional)', 'कूपन कोड (वैकल्पिक)')}
                      placeholderTextColor={colors.muted}
                      style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
                    />
                    <Button
                      title={t('Apply', 'लागू करें')}
                      variant="secondary"
                      size="sm"
                      onPress={async () => {
                        setCouponMsg(null);
                        try {
                          const res = await validateBookCoupon(couponInput.trim());
                          setAppliedCoupon(res);
                          setCouponMsg(`${res.code} applied — ${res.description}`);
                        } catch (e: any) {
                          setAppliedCoupon(null);
                          setCouponMsg(e?.message || 'Invalid coupon');
                        }
                      }}
                    />
                  </View>
                  {couponMsg ? (
                    <Text style={{ color: appliedCoupon ? colors.success : colors.danger, fontSize: 12.5, fontWeight: '600' }}>
                      {couponMsg}
                    </Text>
                  ) : null}

                  <TouchableOpacity onPress={() => setTermsAccepted((v) => !v)} style={styles.checkRow}>
                    {termsAccepted ? <CheckSquare size={20} color={colors.accent} /> : <Square size={20} color={colors.muted} />}
                    <Text style={{ color: colors.text, fontSize: 13, flex: 1, lineHeight: 18 }}>
                      {t(
                        `I understand this is a conditional preorder for ${totalCopies} physical ${totalCopies === 1 ? 'book' : 'books'}. I am paying ${formatPaise(effectiveDepositPaise)} today; ${formatPaise(totalBalancePaise)} will be due later only if printing proceeds, with a 100% refund if cancelled.`,
                        `मैं समझता/समझती हूँ कि यह ${totalCopies} भौतिक पुस्तक का सशर्त प्रीऑर्डर है। आज ${formatPaise(effectiveDepositPaise)} दे रहा/रही हूँ; छपाई न होने पर 100% रिफंड मिलेगा।`
                      )}
                    </Text>
                  </TouchableOpacity>

                  {error ? <Text style={{ color: colors.danger, fontWeight: '600' }}>{error}</Text> : null}

                  <Button
                    title={
                      effectiveDepositPaise === 0
                        ? t('Confirm Free Reservation (₹0)', 'मुफ़्त आरक्षण पुष्टि करें (₹0)')
                        : t(`Pay ${formatPaise(effectiveDepositPaise)} Refundable Deposit`, `${formatPaise(effectiveDepositPaise)} वापसी योग्य राशि दें`)
                    }
                    variant="primary"
                    loading={submitting}
                    onPress={handleCheckout}
                    style={{ marginTop: 6 }}
                  />
                </View>
              )}
            </Card>
          </View>
        )}
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  container: { paddingBottom: 48 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  title: { fontSize: 24, fontWeight: '700' },
  itemRow: { flexDirection: 'row', gap: 12, paddingBottom: 12, borderBottomWidth: 1, alignItems: 'center' },
  thumb: { width: 72, height: 96, borderRadius: 8 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  qtyBtn: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  summaryBox: { borderRadius: 10, borderWidth: 1, padding: 12 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 4 },
});
