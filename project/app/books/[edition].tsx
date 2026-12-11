import React, { useEffect, useRef, useState } from 'react';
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
  Linking,
  useWindowDimensions,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, CheckSquare, Square, FileText, Lock, ShieldCheck, ShoppingCart, Minus, Plus } from 'lucide-react-native';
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
  fetchShippingQuote,
  formatIstDate,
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

export default function BookEditionDetailScreen() {
  const { edition: slugParam } = useLocalSearchParams<{ edition?: string }>();
  const { colors, typography } = useChalkboardTheme();
  const { t, isHindi } = useLanguage();
  const { user } = useAuth();
  const { totalCopies, addToCart } = useBookCart();
  const { width } = useWindowDimensions();
  const isWide = width >= 780;
  const isNarrowPhone = width < 520;
  const scrollRef = useRef<ScrollView>(null);
  const [checkoutY, setCheckoutY] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [eligibleDec20, setEligibleDec20] = useState<boolean | null>(null);

  const [loading, setLoading] = useState(true);
  const [catalog, setCatalog] = useState<BookCatalogResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [buyerName, setBuyerName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [emailVerifiedConfirmed, setEmailVerifiedConfirmed] = useState(Boolean(user?.emailVerified));
  const [phone, setPhone] = useState('');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [shippingPaise, setShippingPaise] = useState<number>(0);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; finalAmountPaise: number; description: string } | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user?.email) {
      setEmail(user.email);
      setEmailVerifiedConfirmed(Boolean(user.emailVerified));
    }
    if (user?.displayName && !buyerName) {
      setBuyerName(user.displayName);
    }
  }, [user?.email, user?.emailVerified, user?.displayName]);

  useEffect(() => {
    fetchBookCatalog()
      .then((res) => {
        setCatalog(res);
        setShippingPaise(res.campaign.shippingFlatPaise || 0);
      })
      .catch((err) => setError(err?.message || 'Failed to load edition'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (/^\d{6}$/.test(pinCode.trim())) {
      fetchShippingQuote(pinCode.trim())
        .then((q) => {
          setShippingPaise(q.shippingPaise);
          setEligibleDec20(Boolean(q.eligibleForDec20Delivery));
        })
        .catch(() => {});
    } else {
      setEligibleDec20(null);
    }
  }, [pinCode]);

  const slug = String(slugParam || 'english').toLowerCase() === 'hindi' ? 'hindi' : 'english';
  const edition = catalog?.editions.find((e) => e.slug === slug);
  const campaign = catalog?.campaign;

  const handleReserve = async () => {
    if (!edition || !campaign) return;
    setError(null);
    if (!termsAccepted) {
      setError(t('Please acknowledge the preorder terms before continuing.', 'आगे बढ़ने से पहले प्रीऑर्डर शर्तें स्वीकार करें।'));
      return;
    }
    try {
      setSubmitting(true);
      const orderResp = await createBookReservation({
        sku: edition.sku,
        quantity,
        email: email.trim(),
        emailVerified: Boolean(user?.emailVerified) || emailVerifiedConfirmed,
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
        description: `${edition.sku} — Refundable Reservation Deposit`,
        order_id: orderResp.orderId,
        prefill: {
          name: buyerName.trim(),
          email: email.trim(),
          contact: phone.trim(),
        },
        notes: {
          reservationId,
          sku: edition.sku,
          stage: 'deposit',
        },
        handler: async (resp: any) => {
          try {
            await verifyBookPayment({
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            router.replace(`/books/order?id=${encodeURIComponent(reservationId)}&token=${encodeURIComponent(guestToken)}` as any);
          } catch (vErr: any) {
            setError(vErr?.message || 'Payment verification failed');
          }
        },
      });
      rzp.open();
    } catch (err: any) {
      setError(err?.message || 'Failed to initiate preorder');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </AppShell>
    );
  }

  if (!edition || !campaign) {
    return (
      <AppShell>
        <Card>
          <Text style={{ color: colors.danger }}>{error || 'Edition not found'}</Text>
          <Button title="Back to Books" variant="secondary" onPress={() => router.push('/books' as any)} style={{ marginTop: 12 }} />
        </Card>
      </AppShell>
    );
  }

  const priceStr = formatPaise(campaign.bookPricePaise * quantity);
  const effectiveDepositPaise = appliedCoupon ? appliedCoupon.finalAmountPaise : campaign.depositPaise * quantity;
  const depositStr = formatPaise(effectiveDepositPaise);
  const balanceStr = formatPaise(campaign.balancePaise * quantity);
  const shippingStr = formatPaise(shippingPaise);
  const balancePlusShippingStr = formatPaise(campaign.balancePaise * quantity + shippingPaise);
  const totalBookPlusShippingStr = formatPaise(campaign.bookPricePaise * quantity + shippingPaise);

  const checkoutEnabled =
    Boolean(catalog?.checkoutAllowed) &&
    (edition.status === 'open_for_reservations' || edition.status === 'balance_collection_open');

  return (
    <AppShell maxWidth={980}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <TouchableOpacity
          onPress={() => router.push('/books' as any)}
          style={styles.backRow}
          accessibilityRole="button"
          accessibilityLabel="Back to all books"
        >
          <ArrowLeft size={16} color={colors.muted} />
          <Text style={{ color: colors.muted, fontSize: 13.5, fontWeight: '600' }}>
            {t('All Book Editions', 'सभी पुस्तक संस्करण')}
          </Text>
        </TouchableOpacity>

        <View style={[styles.topLayout, isWide && styles.topLayoutWide]}>
          {/* Cover Artwork (clean, aspect-ratio preserved, no price/QR overlaid) */}
          <View style={[styles.coverBox, { backgroundColor: colors.surface2, borderColor: colors.line }, isWide && { width: 340 }]}>
            <Image
              source={{ uri: edition.coverImagePath }}
              style={styles.coverImg}
              resizeMode="contain"
              accessibilityLabel={`${edition.titleEn} cover`}
            />
          </View>

          {/* Edition Info */}
          <View style={{ flex: 1, gap: 10 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Pill label="PREORDER ONLY / केवल प्रीऑर्डर" variant="accent" />
              <Pill label={isHindi ? edition.editionLabelHi : edition.editionLabelEn} variant="neutral" />
              {campaign.previewMode ? (
                <Pill label={t('PREORDERS OPENING SOON', 'प्रीऑर्डर जल्द शुरू होंगे')} variant="neutral" />
              ) : null}
            </View>

            <Text style={{ color: colors.muted, fontSize: 12.5, fontWeight: '600' }}>
              SKU: {edition.sku} • {t('Physical Printed Book', 'मुद्रित भौतिक पुस्तक')}
              {edition.pageCount ? ` • ${edition.pageCount} ${t('pages', 'पृष्ठ')}` : ''}
            </Text>

            <Text
              accessibilityRole="header"
              style={[styles.title, { color: colors.text, fontFamily: typography.headingFamily }]}
            >
              {edition.slug === 'english' ? edition.titleEn : edition.titleHi}
            </Text>

            <Text style={{ color: colors.muted, fontSize: 14.5, lineHeight: 21 }}>
              {isHindi ? edition.subtitleHi : edition.subtitleEn}
            </Text>

            <Card style={{ backgroundColor: colors.surface2 }}>
              <Text style={{ color: colors.text, fontSize: 26, fontWeight: '800' }}>
                {shippingPaise > 0 ? totalBookPlusShippingStr : priceStr}{' '}
                <Text style={{ fontSize: 13.5, fontWeight: '500', color: colors.muted }}>
                  {campaign.previewMode
                    ? t('physical book price', 'मुद्रित पुस्तक मूल्य')
                    : shippingPaise === 0
                    ? t('full cost (shipping included)', 'कुल मूल्य (शिपिंग शामिल)')
                    : t(`(${priceStr} book + ${shippingStr} shipping)`, `(${priceStr} पुस्तक + ${shippingStr} शिपिंग)`)}
                </Text>
              </Text>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14, marginTop: 4 }}>
                {t(
                  `Breakdown (${quantity} ${quantity === 1 ? 'copy' : 'copies'}): ${depositStr} refundable now + ${balanceStr} later`,
                  `विवरण (${quantity} प्रति): अभी ${depositStr} वापसी योग्य + बाद में ${balanceStr}`
                )}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 4, lineHeight: 19 }}>
                {t(
                  'Preorders close 15 Dec 2026. Delivery by 20 Dec 2026 for eligible PIN codes if the print target is met. Full refund if we don’t print.',
                  'प्रीऑर्डर 15 दिसम्बर 2026 को बंद होंगे। प्रिंट लक्ष्य पूरा होने पर पात्र पिन कोड के लिए 20 दिसम्बर 2026 तक डिलीवरी। छपाई न होने पर पूरा रिफंड।'
                )}
              </Text>
              {!campaign.previewMode && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                  <Button
                    title={t(`Reserve for ${depositStr}`, `${depositStr} में आरक्षित करें`)}
                    variant="primary"
                    size="sm"
                    onPress={() => scrollRef.current?.scrollTo({ y: Math.max(0, checkoutY - 12), animated: true })}
                  />
                  {edition.samplePdfUrl ? (
                    <Button
                      title={t('Read Sample', 'नमूना पढ़ें')}
                      variant="secondary"
                      size="sm"
                      onPress={() => Linking.openURL(edition.samplePdfUrl!)}
                      icon={<FileText size={15} color={colors.text} />}
                    />
                  ) : null}
                </View>
              )}
              {!campaign.previewMode && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
                    {t('Quantity:', 'मात्रा:')}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setQuantity((q) => Math.max(1, q - 1))}
                    style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Minus size={14} color={colors.text} />
                  </TouchableOpacity>
                  <Text style={{ color: colors.text, fontWeight: '800', minWidth: 20, textAlign: 'center' }}>{quantity}</Text>
                  <TouchableOpacity
                    onPress={() => setQuantity((q) => Math.min(20, q + 1))}
                    style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Plus size={14} color={colors.text} />
                  </TouchableOpacity>
                  <Button
                    title={t('Add to Cart', 'कार्ट में जोड़ें')}
                    variant="secondary"
                    size="sm"
                    onPress={() => addToCart(edition.sku, quantity)}
                    icon={<ShoppingCart size={14} color={colors.text} />}
                  />
                  {totalCopies > 0 && (
                    <Button
                      title={t(`View Cart (${totalCopies})`, `कार्ट देखें (${totalCopies})`)}
                      variant="primary"
                      size="sm"
                      onPress={() => router.push('/books/cart' as any)}
                    />
                  )}
                </View>
              )}
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 4 }}>
                {campaign.previewMode
                  ? t(
                      'Shipping charges and delivery timelines will be announced before preorders open.',
                      'शिपिंग शुल्क और डिलीवरी की समय-सीमा प्रीऑर्डर शुरू होने से पहले घोषित की जाएगी।'
                    )
                  : shippingPaise === 0
                  ? t(
                      `Due later (only if campaign advances): ${balanceStr} remaining (shipping included)`,
                      `बाद में देय (केवल अभियान आगे बढ़ने पर): ${balanceStr} शेष राशि (शिपिंग शामिल)`
                    )
                  : t(
                      `Due later (only if campaign advances): ${balancePlusShippingStr} (${balanceStr} balance + ${shippingStr} shipping)`,
                      `बाद में देय (केवल अभियान आगे बढ़ने पर): ${balancePlusShippingStr} (${balanceStr} शेष + ${shippingStr} शिपिंग)`
                    )}
              </Text>
            </Card>

            {edition.samplePdfUrl ? (
              <Button
                title={t(`Preview ${edition.editionLabelEn} Sample PDF`, `${edition.editionLabelHi} नमूना पीडीएफ देखें`)}
                variant="secondary"
                onPress={() => Linking.openURL(edition.samplePdfUrl!)}
                icon={<FileText size={16} color={colors.text} />}
              />
            ) : null}
          </View>
        </View>

        {/* Terms + Checkout Form */}
        <View onLayout={(e) => setCheckoutY(e.nativeEvent.layout.y)}>
        <Card style={{ marginTop: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <ShieldCheck size={18} color={colors.accent} />
            <Text
              accessibilityRole="header"
              style={[styles.sectionTitle, { color: colors.text, fontFamily: typography.headingFamily }]}
            >
              {t('Reservation Terms & Shipping Details', 'आरक्षण शर्तें और शिपिंग विवरण')}
            </Text>
          </View>

          <View style={[styles.termsRepeatBox, { backgroundColor: colors.surface2, borderColor: colors.line }]}>
            <Text style={{ color: colors.text, fontSize: 13.5, lineHeight: 20 }}>
              {t(
                `Preorders close 15 Dec 2026. Delivery by 20 Dec 2026 for eligible PIN codes if the print target is met. ${priceStr} including shipping: ${depositStr} refundable now, ${balanceStr} later. Full refund if we don’t print.`,
                `प्रीऑर्डर 15 दिसम्बर 2026 को बंद होंगे। प्रिंट लक्ष्य पूरा होने पर पात्र पिन कोड के लिए 20 दिसम्बर 2026 तक डिलीवरी। शिपिंग सहित ${priceStr}: अभी ${depositStr} वापसी योग्य, बाद में ${balanceStr}। छपाई न होने पर पूरा रिफंड।`
              )}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12.5, marginTop: 8 }}>
              {t('Reservation closes (IST):', 'आरक्षण अंतिम तिथि (IST):')}{' '}
              {formatIstDate(campaign.reservationDeadlineIst) || t('15 Dec 2026, 11:59 pm IST', '15 दिसम्बर 2026, रात 11:59 IST')} •{' '}
              {t('Balance closes (IST):', 'शेष अंतिम तिथि (IST):')}{' '}
              {formatIstDate(campaign.balanceDeadlineIst) || t('To be confirmed with printer', 'प्रिंटर के साथ तय किया जाएगा')}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12.5, marginTop: 2 }}>
              {t('Cancellation cutoff (IST):', 'रद्दीकरण सीमा (IST):')}{' '}
              {formatIstDate(campaign.cancellationCutoffIst) || t('15 Dec 2026, 11:59 pm IST', '15 दिसम्बर 2026, रात 11:59 IST')} •{' '}
              {t('Refund initiation:', 'रिफंड अवधि:')} {campaign.refundInitiationWindow || t('Within 24 hours', '24 घंटे के भीतर')}
            </Text>
          </View>

          {!checkoutEnabled ? (
            <View style={[styles.blockedBox, { backgroundColor: colors.surface2, borderColor: colors.accent }]}>
              <Lock size={18} color={colors.accent} />
              <Text style={{ color: colors.text, fontSize: 13.5, flex: 1 }}>
                {t(
                  'Preorders opening soon. Shipping charges and delivery timelines will be announced before preorders open.',
                  'प्रीऑर्डर जल्द शुरू होंगे। शिपिंग शुल्क और डिलीवरी की समय-सीमा प्रीऑर्डर शुरू होने से पहले घोषित की जाएगी।'
                )}
              </Text>
            </View>
          ) : !user ? (
            <View style={[styles.blockedBox, { backgroundColor: colors.surface2, borderColor: colors.accent, flexDirection: 'column', alignItems: 'flex-start' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Lock size={18} color={colors.accent} />
                <Text style={{ color: colors.text, fontSize: 14.5, fontWeight: '700' }}>
                  {t('Sign in required to place a preorder', 'प्रीऑर्डर करने के लिए साइन इन आवश्यक है')}
                </Text>
              </View>
              <Text style={{ color: colors.muted, fontSize: 13.5, lineHeight: 20 }}>
                {t(
                  'Please sign in to your Astra account so your reservation, receipt, and refund status stay linked to your account.',
                  'कृपया अपने अस्त्रा खाते में साइन इन करें ताकि आपका आरक्षण, रसीद और रिफंड स्थिति आपके खाते से जुड़ी रहे।'
                )}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <Button
                  title={t('Sign In', 'साइन इन करें')}
                  variant="primary"
                  size="sm"
                  onPress={() => router.push('/login' as any)}
                />
                <Button
                  title={t('Create Account', 'नया खाता बनाएं')}
                  variant="secondary"
                  size="sm"
                  onPress={() => router.push('/signup' as any)}
                />
              </View>
            </View>
          ) : (
            <View style={styles.formGrid}>
            <Text nativeID="book-label-name" style={[styles.label, { color: colors.text }]}>{t('Full Name', 'पूरा नाम')}</Text>
            <TextInput
              value={buyerName}
              onChangeText={setBuyerName}
              accessibilityLabel={t('Full Name', 'पूरा नाम')}
              accessibilityLabelledBy="book-label-name"
              placeholder={t('Enter your full name', 'अपना पूरा नाम लिखें')}
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
            />

            <Text nativeID="book-label-email" style={[styles.label, { color: colors.text }]}>{t('Verified Email', 'सत्यापित ईमेल')}</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              accessibilityLabel={t('Verified Email', 'सत्यापित ईमेल')}
              accessibilityLabelledBy="book-label-email"
              keyboardType="email-address"
              autoCapitalize="none"
              editable={!user?.email}
              placeholder="name@example.com"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
            />
            {!user?.emailVerified && (
              <TouchableOpacity
                onPress={() => setEmailVerifiedConfirmed((v) => !v)}
                style={styles.checkRow}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: emailVerifiedConfirmed }}
              >
                {emailVerifiedConfirmed ? <CheckSquare size={18} color={colors.accent} /> : <Square size={18} color={colors.muted} />}
                <Text style={{ color: colors.muted, fontSize: 13, flex: 1 }}>
                  {t(
                    'I confirm this email address is active for my receipt and private order link (or sign in with Google).',
                    'मैं पुष्टि करता/करती हूँ कि यह ईमेल रसीद और ऑर्डर लिंक के लिए सक्रिय है।'
                  )}
                </Text>
              </TouchableOpacity>
            )}

            <Text nativeID="book-label-phone" style={[styles.label, { color: colors.text }]}>{t('Phone Number', 'फ़ोन नंबर')}</Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              accessibilityLabel={t('Phone Number', 'फ़ोन नंबर')}
              accessibilityLabelledBy="book-label-phone"
              keyboardType="phone-pad"
              placeholder="10-digit mobile number"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
            />

            <Text nativeID="book-label-line1" style={[styles.label, { color: colors.text }]}>{t('Shipping Address Line 1', 'डिलीवरी पता (पंक्ति 1)')}</Text>
            <TextInput
              value={line1}
              onChangeText={setLine1}
              accessibilityLabel={t('Shipping Address Line 1', 'डिलीवरी पता (पंक्ति 1)')}
              accessibilityLabelledBy="book-label-line1"
              placeholder={t('House / Street / Locality', 'मकान नंबर / गली / मोहल्ला')}
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
            />

            <Text nativeID="book-label-line2" style={[styles.label, { color: colors.text }]}>{t('Address Line 2 (Optional)', 'पता पंक्ति 2 (वैकल्पिक)')}</Text>
            <TextInput
              value={line2}
              onChangeText={setLine2}
              accessibilityLabel={t('Address Line 2 (Optional)', 'पता पंक्ति 2 (वैकल्पिक)')}
              accessibilityLabelledBy="book-label-line2"
              placeholder={t('Landmark / Apartment', 'निकटतम स्थान')}
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
            />

            <View style={{ flexDirection: isNarrowPhone ? 'column' : 'row', gap: 10 }}>
              <View style={isNarrowPhone ? { width: '100%' } : { flex: 1 }}>
                <Text nativeID="book-label-city" style={[styles.label, { color: colors.text }]}>{t('City', 'शहर')}</Text>
                <TextInput
                  value={city}
                  onChangeText={setCity}
                  accessibilityLabel={t('City', 'शहर')}
                  accessibilityLabelledBy="book-label-city"
                  style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
                />
              </View>
              <View style={isNarrowPhone ? { width: '100%' } : { flex: 1 }}>
                <Text nativeID="book-label-state" style={[styles.label, { color: colors.text }]}>{t('State', 'राज्य')}</Text>
                <TextInput
                  value={stateName}
                  onChangeText={setStateName}
                  accessibilityLabel={t('State', 'राज्य')}
                  accessibilityLabelledBy="book-label-state"
                  style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
                />
              </View>
              <View style={isNarrowPhone ? { width: '100%' } : { width: 140 }}>
                <Text nativeID="book-label-pin" style={[styles.label, { color: colors.text }]}>{t('PIN Code', 'पिन कोड')}</Text>
                <TextInput
                  value={pinCode}
                  onChangeText={setPinCode}
                  accessibilityLabel={t('PIN Code', 'पिन कोड')}
                  accessibilityLabelledBy="book-label-pin"
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="110001"
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
                />
              </View>
            </View>
            {eligibleDec20 !== null && (
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: eligibleDec20 ? colors.success : colors.muted }}>
                {eligibleDec20
                  ? t(
                      `PIN ${pinCode} is eligible for delivery by 20 Dec 2026 if the print target is met.`,
                      `पिन कोड ${pinCode} प्रिंट लक्ष्य पूरा होने पर 20 दिसम्बर 2026 तक डिलीवरी के लिए पात्र है।`
                    )
                  : t(
                      `PIN ${pinCode}: Standard courier delivery after printing (20 Dec express reach applies to eligible PINs only).`,
                      `पिन कोड ${pinCode}: छपाई के बाद सामान्य कूरियर डिलीवरी (20 दिसम्बर एक्सप्रेस डिलीवरी केवल पात्र पिन कोड के लिए)।`
                    )}
              </Text>
            )}

            <TouchableOpacity
              onPress={() => setTermsAccepted((v) => !v)}
              style={[styles.checkRow, { marginTop: 8 }]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: termsAccepted }}
            >
              {termsAccepted ? <CheckSquare size={20} color={colors.accent} /> : <Square size={20} color={colors.muted} />}
              <Text style={{ color: colors.text, fontSize: 13.5, flex: 1, lineHeight: 19 }}>
                {t(
                  `I understand this is a conditional preorder of 1 physical copy (${edition.sku}). I am paying ${depositStr} today; ${balancePlusShippingStr} (balance + shipping) will be due separately only if the reservation target is met, and I will receive a 100% refund if printing does not proceed.`,
                  `मैं समझता/समझती हूँ कि यह 1 भौतिक पुस्तक (${edition.sku}) का सशर्त प्रीऑर्डर है। आज ${depositStr} का भुगतान कर रहा/रही हूँ; लक्ष्य पूरा होने पर ही ${balancePlusShippingStr} (शेष + शिपिंग) अलग से देय होगा, और छपाई न होने पर 100% रिफंड मिलेगा।`
                )}
              </Text>
            </TouchableOpacity>

            {error ? (
              <Text style={{ color: colors.danger, fontSize: 13.5, fontWeight: '600' }}>{error}</Text>
            ) : null}

            {/* Coupon Code Input */}
            <Text nativeID="book-label-coupon" style={[styles.label, { color: colors.text }]}>{t('Coupon Code (Optional)', 'कूपन कोड (वैकल्पिक)')}</Text>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                value={couponInput}
                onChangeText={setCouponInput}
                accessibilityLabel={t('Coupon Code (Optional)', 'कूपन कोड (वैकल्पिक)')}
                accessibilityLabelledBy="book-label-coupon"
                autoCapitalize="characters"
                placeholder={t('Enter coupon code', 'कूपन कोड लिखें')}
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

            <Button
              title={
                effectiveDepositPaise === 0
                  ? t('Confirm Free Reservation (₹0)', 'मुफ़्त आरक्षण पुष्टि करें (₹0)')
                  : t(`Pay ${depositStr} Refundable Deposit`, `${depositStr} वापसी योग्य आरक्षण राशि दें`)
              }
              variant="primary"
              disabled={submitting}
              loading={submitting}
              onPress={handleReserve}
              style={{ marginTop: 8 }}
            />
          </View>
          )}
        </Card>
        </View>
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  container: { paddingBottom: 48 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  topLayout: { gap: 18 },
  topLayoutWide: { flexDirection: 'row', alignItems: 'flex-start' },
  coverBox: {
    width: '100%',
    aspectRatio: 0.75,
    maxHeight: 420,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverImg: { width: '100%', height: '100%' },
  title: { fontSize: 24, fontWeight: '700', lineHeight: 30 },
  sectionTitle: { fontSize: 19, fontWeight: '700' },
  termsRepeatBox: { padding: 12, borderRadius: 10, borderWidth: 1, marginBottom: 14 },
  blockedBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, borderWidth: 1, marginBottom: 14 },
  formGrid: { gap: 8 },
  label: { fontSize: 13, fontWeight: '700', marginTop: 4 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14.5 },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 4 },
});
