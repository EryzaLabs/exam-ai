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
  Linking,
  useWindowDimensions,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, CheckCircle2, Download, FileText, ShieldCheck } from 'lucide-react-native';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Pill from '@/components/chalkboard/Pill';
import Button from '@/components/chalkboard/Button';
import { openInAppViewer } from '@/components/chalkboard/InAppViewerModal';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { useLanguage } from '@/context/language-context';
import { useAuth } from '@/context/auth-context';
import { useAppConfig } from '@/context/app-config-context';
import { canInitiateCheckout } from '@/config/checkout-policy';
import { openNativeRazorpay } from '@/lib/nativeRazorpay';
import {
  createDigitalBookOrder,
  resolveBookAssetUrl,
  DigitalBookCatalogResponse,
  DigitalBookOrderPublic,
  fetchDigitalCatalog,
  formatPaise,
  getDigitalDownloadUrl,
  verifyDigitalBookPayment,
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
  const { isFeatureEnabled } = useAppConfig();
  const inAppCheckoutAllowed = canInitiateCheckout(
    isFeatureEnabled('androidInAppCheckoutEnabled', true)
  );
  const { width } = useWindowDimensions();
  const isWide = width >= 780;

  const [loading, setLoading] = useState(true);
  const [catalog, setCatalog] = useState<DigitalBookCatalogResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [includeBoth, setIncludeBoth] = useState(false);
  const [paidOrder, setPaidOrder] = useState<DigitalBookOrderPublic | null>(null);

  const [buyerName, setBuyerName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState('');

  useEffect(() => {
    if (user?.email && !email) setEmail(user.email);
    if (user?.displayName && !buyerName) setBuyerName(user.displayName);
  }, [user?.email, user?.displayName]);

  useEffect(() => {
    fetchDigitalCatalog()
      .then((res) => setCatalog(res))
      .catch((err) => setError(err?.message || 'Failed to load edition'))
      .finally(() => setLoading(false));
  }, []);

  const slug = String(slugParam || '').trim().toLowerCase();
  // Strict lookup: NEVER fall back to another product for an unknown slug!
  const edition = catalog?.editions.find(
    (e) =>
      e.slug.toLowerCase() === slug ||
      e.sku.toLowerCase() === slug ||
      (e.id && e.id.toLowerCase() === slug)
  );
  // Only offer a bundle when an explicit bundle contains this book's SKU
  const matchingBundle = edition
    ? (catalog?.bundles || []).find((b) => b.enabled && b.skus.includes(edition.sku))
    : undefined;
  const otherEdition = matchingBundle
    ? catalog?.editions.find(
        (e) => matchingBundle.skus.includes(e.sku) && e.sku !== edition?.sku
      )
    : undefined;

  const handleBuy = async () => {
    if (!edition || !catalog) return;
    setError(null);
    if (buyerName.trim().length < 2) {
      setError(t('Please enter your full name.', 'कृपया अपना पूरा नाम दर्ज करें।'));
      return;
    }
    if (!email.trim().includes('@')) {
      setError(t('Please enter a valid email address.', 'कृपया सही ईमेल पता दर्ज करें।'));
      return;
    }

    const skus =
      includeBoth && matchingBundle ? matchingBundle.skus : [edition.sku];

    try {
      setSubmitting(true);
      const orderResp: any = await createDigitalBookOrder({
        skus,
        bundleId: includeBoth && matchingBundle ? matchingBundle.id : undefined,
        buyerName: buyerName.trim(),
        email: email.trim(),
        phone: phone.trim(),
      });

      if (orderResp.alreadyOwned && orderResp.order) {
        setPaidOrder(orderResp.order);
        router.replace(
          `/books/order?id=${encodeURIComponent(orderResp.order.id)}&token=${encodeURIComponent(orderResp.order.accessToken)}` as any
        );
        return;
      }

      if (Platform.OS !== 'web') {
        const resp = await openNativeRazorpay({
          key: orderResp.keyId,
          amount: orderResp.amountPaise,
          currency: orderResp.currency,
          name: 'Astra Exam AI Books',
          description:
            includeBoth && matchingBundle
              ? matchingBundle.titleEn
              : `${edition.editionLabelEn} (${edition.editionYear || 2027} PDF)`,
          order_id: orderResp.orderId,
          prefill: {
            name: buyerName.trim(),
            email: email.trim(),
            contact: phone.trim(),
          },
          theme: { color: '#f2c94c' },
        });
        const verified = await verifyDigitalBookPayment({
          razorpay_order_id: resp.razorpay_order_id,
          razorpay_payment_id: resp.razorpay_payment_id,
          razorpay_signature: resp.razorpay_signature,
        });
        setPaidOrder(verified.order);
        router.replace(
          `/books/order?id=${encodeURIComponent(verified.order.id)}&token=${encodeURIComponent(verified.order.accessToken)}` as any
        );
        return;
      }

      const scriptOk = await loadRazorpayCheckoutScript();
      if (!scriptOk || !(window as any).Razorpay) {
        setError(t('Unable to load Razorpay checkout. Please try again.', 'Razorpay लोड नहीं हो सका। कृपया पुनः प्रयास करें।'));
        return;
      }

      const rzp = new (window as any).Razorpay({
        key: orderResp.keyId,
        amount: orderResp.amountPaise,
        currency: orderResp.currency,
        name: 'Astra Exam AI Books',
        description:
          skus.length === 2
            ? 'English & Hindi Digital Revision Guides (2027)'
            : `${edition.editionLabelEn} (2027 PDF)`,
        order_id: orderResp.orderId,
        prefill: {
          name: buyerName.trim(),
          email: email.trim(),
          contact: phone.trim(),
        },
        handler: async (resp: any) => {
          try {
            const verified = await verifyDigitalBookPayment({
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            setPaidOrder(verified.order);
            router.replace(
              `/books/order?id=${encodeURIComponent(verified.order.id)}&token=${encodeURIComponent(verified.order.accessToken)}` as any
            );
          } catch (vErr: any) {
            setError(vErr?.message || 'Payment verification failed');
          }
        },
      });
      rzp.open();
    } catch (err: any) {
      setError(err?.message || 'Failed to start checkout');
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

  if (!edition || !catalog) {
    return (
      <AppShell>
        <Card>
          <Text style={{ color: colors.danger }}>{error || 'Edition not found'}</Text>
          <Button title="Back to Books" variant="secondary" onPress={() => router.push('/books' as any)} style={{ marginTop: 12 }} />
        </Card>
      </AppShell>
    );
  }

  const unitPricePaise =
    typeof edition.pricePaise === 'number' ? edition.pricePaise : catalog.pricePaise;
  const unitMrpPaise =
    typeof edition.mrpPaise === 'number' ? edition.mrpPaise : catalog.mrpPaise || 0;
  const totalPaise =
    includeBoth && matchingBundle ? matchingBundle.bundlePricePaise : unitPricePaise;
  const totalStr = formatPaise(totalPaise);
  const singleStr = unitPricePaise === 0 ? t('FREE', 'निःशुल्क') : formatPaise(unitPricePaise);
  const mrpStr = unitMrpPaise > 0 ? formatPaise(unitMrpPaise) : '';
  const pctOff =
    unitMrpPaise > unitPricePaise && unitPricePaise > 0
      ? Math.round(((unitMrpPaise - unitPricePaise) / unitMrpPaise) * 100)
      : 0;
  const highlights = isHindi ? edition.highlightsHi : edition.highlightsEn;

  return (
    <AppShell maxWidth={960}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <TouchableOpacity onPress={() => router.push('/books' as any)} style={styles.backRow}>
          <ArrowLeft size={16} color={colors.muted} />
          <Text style={{ color: colors.muted, fontSize: 13.5, fontWeight: '600' }}>
            {t('All Digital Editions', 'सभी डिजिटल संस्करण')}
          </Text>
        </TouchableOpacity>

        <View style={[styles.topLayout, isWide && styles.topLayoutWide]}>
          <View style={[styles.coverBox, { backgroundColor: colors.surface2, borderColor: colors.line }, isWide && { width: 320 }]}>
            <Image
              source={{ uri: resolveBookAssetUrl(edition.coverImagePath) }}
              style={styles.coverImg}
              resizeMode="contain"
              accessibilityLabel={`${edition.editionLabelEn} cover`}
            />
          </View>

          <View style={{ flex: 1, gap: 12 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Pill label={t('DIGITAL PDF • INSTANT DOWNLOAD', 'डिजिटल PDF • तुरंत डाउनलोड')} variant="accent" />
              <Pill label={isHindi ? edition.editionLabelHi : edition.editionLabelEn} variant="neutral" />
            </View>

            <Text style={{ color: colors.muted, fontSize: 12.5, fontWeight: '600' }}>
              {edition.pageCount} {t('pages', 'पृष्ठ')} • {edition.editionYear || 2027} {t('Revision Edition', 'रिवीजन संस्करण')}
            </Text>

            <Text style={[styles.title, { color: colors.text, fontFamily: typography.headingFamily }]}>
              {isHindi ? edition.titleHi : edition.titleEn}
            </Text>

            <Text style={{ color: colors.muted, fontSize: 14.5, lineHeight: 21 }}>
              {isHindi ? edition.subtitleHi : edition.subtitleEn}
            </Text>

            <Card style={{ backgroundColor: colors.surface2, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <Text style={{ color: colors.text, fontSize: 28, fontWeight: '800' }}>{singleStr}</Text>
                {unitMrpPaise > unitPricePaise && mrpStr ? (
                  <Text style={{ fontSize: 16, fontWeight: '600', color: colors.muted, textDecorationLine: 'line-through' }}>
                    MRP {mrpStr}
                  </Text>
                ) : null}
                {pctOff > 0 ? (
                  <Pill label={t(`${pctOff}% OFF`, `${pctOff}% छूट`)} variant="accent" />
                ) : null}
                <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted }}>
                  {t('one-time payment • lifetime PDF access', 'एक बार भुगतान • आजीवन PDF एक्सेस')}
                </Text>
              </View>
              <View style={{ gap: 6, marginTop: 4 }}>
                {highlights.map((h, i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                    <CheckCircle2 size={15} color={colors.accent} />
                    <Text style={{ color: colors.text, fontSize: 13.5, flex: 1 }}>{h}</Text>
                  </View>
                ))}
              </View>
              <View style={{ gap: 8, marginTop: 6 }}>
                {(edition.samplePdfUrls && edition.samplePdfUrls.length > 0
                  ? edition.samplePdfUrls
                  : edition.samplePdfUrl
                  ? [{ url: edition.samplePdfUrl, labelEn: 'Preview Free Sample PDF', labelHi: 'निःशुल्क नमूना PDF देखें' }]
                  : []
                ).map((sample, idx) => (
                  <Button
                    key={`${sample.url}-${idx}`}
                    title={isHindi ? sample.labelHi || sample.labelEn : sample.labelEn}
                    variant="secondary"
                    size="sm"
                    onPress={() =>
                      openInAppViewer({
                        url: resolveBookAssetUrl(sample.url),
                        title: isHindi ? sample.labelHi || sample.labelEn : sample.labelEn,
                        type: 'pdf',
                      })
                    }
                    icon={<FileText size={15} color={colors.text} />}
                  />
                ))}
              </View>
            </Card>
          </View>
        </View>

        {paidOrder ? (
          <Card style={{ marginTop: 18, borderColor: colors.accent, gap: 10 }}>
            <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 15 }}>
              {t('Payment Confirmed — Your PDF Is Ready!', 'भुगतान सफल — आपकी PDF तैयार है!')}
            </Text>
            {paidOrder.downloads.map((dl) => {
              const dlUrl = getDigitalDownloadUrl(dl.downloadPath);
              const viewUrl = `${dlUrl}${dlUrl.includes('?') ? '&' : '?'}inline=1`;
              return (
                <View key={dl.sku} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Button
                    title={t(`Download ${dl.labelEn} (${dl.pageCount} pages)`, `${dl.labelHi} डाउनलोड करें (${dl.pageCount} पृष्ठ)`)}
                    variant="primary"
                    onPress={() => Linking.openURL(dlUrl)}
                    icon={<Download size={16} color={colors.accentText} />}
                    style={{ flex: 1, minWidth: 220 }}
                  />
                  <Button
                    title={t('Read Online', 'ऑनलाइन पढ़ें')}
                    variant="secondary"
                    onPress={() =>
                      openInAppViewer({
                        url: viewUrl,
                        title: dl.labelEn,
                        type: 'pdf',
                      })
                    }
                    icon={<FileText size={16} color={colors.text} />}
                  />
                </View>
              );
            })}
          </Card>
        ) : !inAppCheckoutAllowed ? (
          <Card style={{ marginTop: 18, gap: 10 }}>
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: typography.headingFamily }]}>
              {t('Access Your Purchased Books', 'अपनी खरीदी हुई पुस्तकें खोलें')}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13.5, lineHeight: 20 }}>
              {t(
                'Already own this edition? Sign in with your account email and open My Books to read or download immediately. In-app checkout is currently disabled for this app distribution.',
                'क्या यह संस्करण पहले से आपके पास है? अपने खाते के ईमेल से साइन इन करें और तुरंत पढ़ने या डाउनलोड करने के लिए My Books खोलें।'
              )}
            </Text>
            <Button
              title={t('Open My Books', 'मेरी पुस्तकें खोलें')}
              variant="secondary"
              onPress={() => router.push('/books/order' as any)}
            />
          </Card>
        ) : (
          <Card style={{ marginTop: 18, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={18} color={colors.accent} />
              <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: typography.headingFamily }]}>
                {t('Instant Digital Checkout', 'तुरंत डिजिटल चेकआउट')}
              </Text>
            </View>

            {error ? (
              <Text style={{ color: colors.danger, fontSize: 13.5 }}>{error}</Text>
            ) : null}

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.text }]}>{t('Full Name *', 'पूरा नाम *')}</Text>
              <TextInput
                value={buyerName}
                onChangeText={setBuyerName}
                placeholder={t('Enter your full name', 'अपना पूरा नाम लिखें')}
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.text }]}>{t('Email Address *', 'ईमेल पता *')}</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="you@example.com"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.text }]}>{t('Phone Number (optional)', 'फ़ोन नंबर (वैकल्पिक)')}</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="10-digit mobile number"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
              />
            </View>

            {matchingBundle && otherEdition ? (
              <TouchableOpacity
                onPress={() => setIncludeBoth((v) => !v)}
                style={[
                  styles.comboBox,
                  {
                    borderColor: includeBoth ? colors.accent : colors.line,
                    backgroundColor: colors.surface2,
                  },
                ]}
              >
                <CheckCircle2 size={18} color={includeBoth ? colors.accent : colors.muted} />
                <Text style={{ color: colors.text, fontSize: 13.5, flex: 1 }}>
                  {isHindi
                    ? `${matchingBundle.titleHi || matchingBundle.titleEn} — ${formatPaise(matchingBundle.bundlePricePaise)}`
                    : `${matchingBundle.titleEn} — ${formatPaise(matchingBundle.bundlePricePaise)}`}
                </Text>
              </TouchableOpacity>
            ) : null}

            <Button
              title={
                submitting
                  ? t('Opening Razorpay...', 'Razorpay खुल रहा है...')
                  : t(`Pay ${totalStr} & Download PDF`, `${totalStr} भुगतान करें और PDF डाउनलोड करें`)
              }
              variant="primary"
              disabled={submitting}
              onPress={handleBuy}
              icon={<Download size={16} color={colors.accentText} />}
            />

            <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>
              {t(
                'Secured by Razorpay. No shipping needed — instant PDF download unlocks immediately after payment.',
                'Razorpay द्वारा सुरक्षित। कोई शिपिंग नहीं — भुगतान के तुरंत बाद PDF डाउनलोड उपलब्ध।'
              )}
            </Text>
          </Card>
        )}

        {/* Revision Plan & Full Index Preview */}
        <Card style={{ marginTop: 18, gap: 12 }}>
          <View style={{ gap: 4 }}>
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: typography.headingFamily }]}>
              {t('Inside the Book: Revision Plan & Full Index', 'पुस्तक के अंदर: रिवीजन योजना और पूर्ण अनुक्रमणिका')}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13.5, lineHeight: 20 }}>
              {t(
                '42 chapters organized by priority (A / B / C), 10–12 day revision plan, 2 full 120-question mock tests with solutions, and a 490-topic A–Z index. Tap any page to view full size.',
                'प्राथमिकता के अनुसार 42 अध्याय (A / B / C), 10–12 दिन की रिवीजन योजना, हल सहित 2 पूर्ण 120-प्रश्नों के मॉक टेस्ट और 490 विषयों की A–Z अनुक्रमणिका। बड़ा देखने के लिए किसी भी पृष्ठ पर टैप करें।'
              )}
            </Text>
          </View>
          <View style={[styles.indexGrid, isWide && styles.indexGridWide]}>
            {(edition.previewImages || []).map((img) => ({
              uri: resolveBookAssetUrl(img.url),
              label: t(img.labelEn || 'Preview', img.labelHi || img.labelEn || 'पृष्ठ'),
            })).map((pg) => (
              <TouchableOpacity
                key={pg.uri}
                onPress={() =>
                  openInAppViewer({
                    url: pg.uri,
                    title: pg.label,
                    type: 'image',
                  })
                }
                style={[styles.indexCard, isWide && { flex: 1 }, { borderColor: colors.line, backgroundColor: colors.surface2 }]}
                accessibilityRole="button"
                accessibilityLabel={`Open ${pg.label}`}
              >
                <Image source={{ uri: pg.uri }} style={styles.indexImg} resizeMode="contain" />
                <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700', textAlign: 'center', paddingVertical: 6 }}>
                  {pg.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>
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
  coverBox: { height: 390, borderRadius: 14, borderWidth: 1, padding: 12, alignItems: 'center', justifyContent: 'center' },
  coverImg: { width: '100%', height: '100%' },
  title: { fontSize: 24, fontWeight: '800', lineHeight: 30 },
  sectionTitle: { fontSize: 18, fontWeight: '800' },
  field: { gap: 5 },
  label: { fontSize: 13, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14.5 },
  comboBox: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 10, padding: 12 },
  indexGrid: { gap: 12 },
  indexGridWide: { flexDirection: 'row', alignItems: 'stretch' },
  indexCard: { borderWidth: 1, borderRadius: 12, overflow: 'hidden', padding: 6 },
  indexImg: { width: '100%', aspectRatio: 1076 / 1521, borderRadius: 8 },
});
