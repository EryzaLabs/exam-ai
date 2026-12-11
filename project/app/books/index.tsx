import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
  Linking,
} from 'react-native';
import { router } from 'expo-router';
import { BookOpen, ShieldCheck, ArrowRight, FileText, Package, HelpCircle, ShoppingCart } from 'lucide-react-native';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Pill from '@/components/chalkboard/Pill';
import Button from '@/components/chalkboard/Button';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { useLanguage } from '@/context/language-context';
import { useBookCart } from '@/services/book-cart';
import {
  BookCatalogResponse,
  BookEditionPublic,
  fetchBookCatalog,
  formatIstDate,
  formatPaise,
} from '@/services/book-service';

export default function BooksStorefrontScreen() {
  const { colors, typography } = useChalkboardTheme();
  const { t, isHindi } = useLanguage();
  const { width } = useWindowDimensions();
  const { totalCopies, getQty, addToCart, setQuantity } = useBookCart();
  const isWide = width >= 760;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<BookCatalogResponse | null>(null);

  useEffect(() => {
    fetchBookCatalog()
      .then((res) => setCatalog(res))
      .catch((err) => setError(err?.message || 'Unable to load books catalog'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <AppShell>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={{ color: colors.muted, marginTop: 10 }}>
            {t('Loading Astra Books...', 'अस्त्रा पुस्तकें लोड हो रही हैं...')}
          </Text>
        </View>
      </AppShell>
    );
  }

  const campaign = catalog?.campaign;
  const editions = catalog?.editions || [];

  const priceStr = campaign ? formatPaise(campaign.bookPricePaise) : '₹599';
  const depositStr = campaign ? formatPaise(campaign.depositPaise) : '₹149';
  const balanceStr = campaign ? formatPaise(campaign.balancePaise) : '₹450';

  const scopeTextEn =
    campaign?.thresholdScope === 'combined'
      ? `Both English and Hindi editions share a combined target (${campaign.reservationTarget} paid reservations, then ${campaign.fullyPaidTarget} fully paid copies).`
      : `Each edition has its own separate target (${campaign?.reservationTarget ?? 40} paid reservations, then ${campaign?.fullyPaidTarget ?? 40} fully paid copies per edition). An unsuccessful edition is refunded independently.`;

  const scopeTextHi =
    campaign?.thresholdScope === 'combined'
      ? `अंग्रेज़ी और हिंदी दोनों संस्करणों का साझा लक्ष्य है (${campaign.reservationTarget} सशुल्क आरक्षण, फिर ${campaign.fullyPaidTarget} पूर्ण भुगतान प्रतियां)।`
      : `प्रत्येक संस्करण का अपना अलग लक्ष्य है (${campaign?.reservationTarget ?? 40} सशुल्क आरक्षण, फिर प्रति संस्करण ${campaign?.fullyPaidTarget ?? 40} पूर्ण भुगतान प्रतियां)। एक संस्करण के असफल होने पर भी दूसरे के रिफंड पर कोई असर नहीं होगा।`;

  const renderEditionCard = (ed: BookEditionPublic) => {
    const isEnglishEd = ed.slug === 'english';
    const title = isEnglishEd
      ? ed.titleEn
      : ed.titleHi;
    const editionBadge = isHindi ? ed.editionLabelHi : ed.editionLabelEn;

    return (
      <Card
        key={ed.sku}
        style={isWide ? { ...styles.editionCard, flex: 1 } : styles.editionCard}
      >
        <View style={[styles.coverFrame, { backgroundColor: colors.surface2, borderColor: colors.line }]}>
          <Image
            source={{ uri: ed.coverImagePath }}
            style={styles.coverImage}
            resizeMode="contain"
            accessibilityLabel={`${ed.titleEn} cover`}
          />
        </View>

        <View style={styles.cardBody}>
          <View style={styles.badgeRow}>
            <Pill label="PREORDER ONLY / केवल प्रीऑर्डर" variant="accent" />
            <Pill label={editionBadge} variant="neutral" />
          </View>

          <Text style={[styles.skuText, { color: colors.muted }]}>
            SKU: {ed.sku} • {t('Physical Printed Book', 'मुद्रित भौतिक पुस्तक')}
          </Text>

          <Text style={[styles.editionTitle, { color: colors.text, fontFamily: typography.headingFamily }]}>
            {title}
          </Text>

          <View style={[styles.priceBox, { backgroundColor: colors.surface2, borderColor: colors.line }]}>
            <Text style={[styles.priceMain, { color: colors.text }]}>
              {priceStr}{' '}
              <Text style={{ fontSize: 13, fontWeight: '500', color: colors.muted }}>
                {t('including shipping', 'शिपिंग सहित')}
              </Text>
            </Text>
            <Text style={{ fontSize: 13.5, color: colors.text, fontWeight: '700', marginTop: 4 }}>
              {t(
                `${depositStr} refundable now, ${balanceStr} later. Full refund if we don’t print.`,
                `अभी ${depositStr} वापसी योग्य, बाद में ${balanceStr}। छपाई न होने पर पूरा रिफंड।`
              )}
            </Text>
            <Text style={{ fontSize: 12.5, color: colors.muted, marginTop: 4, lineHeight: 18 }}>
              {t(
                'Preorders close 15 Dec 2026. Delivery by 20 Dec 2026 for eligible PIN codes if the print target is met.',
                'प्रीऑर्डर 15 दिसम्बर 2026 को बंद होंगे। प्रिंट लक्ष्य पूरा होने पर पात्र पिन कोड के लिए 20 दिसम्बर 2026 तक डिलीवरी।'
              )}
            </Text>
            {!campaign?.previewMode && (
              <Text style={{ fontSize: 12, color: colors.muted, marginTop: 4 }}>
                {t(
                  `Progress: ${ed.counts.paidReservations}/${campaign?.reservationTarget ?? 40} reservations • ${ed.counts.fullyPaidCopies}/${campaign?.fullyPaidTarget ?? 40} fully paid`,
                  `प्रगति: ${ed.counts.paidReservations}/${campaign?.reservationTarget ?? 40} आरक्षण • ${ed.counts.fullyPaidCopies}/${campaign?.fullyPaidTarget ?? 40} पूर्ण भुगतान`
                )}
              </Text>
            )}
          </View>

          <View style={styles.cardActions}>
            {!campaign?.previewMode && (
              getQty(ed.sku) > 0 ? (
                <Button
                  title={t(`In Cart (${getQty(ed.sku)}) • +1`, `कार्ट में (${getQty(ed.sku)}) • +1`)}
                  variant="secondary"
                  onPress={() => addToCart(ed.sku, 1)}
                  icon={<ShoppingCart size={15} color={colors.text} />}
                />
              ) : (
                <Button
                  title={t('Add to Cart', 'कार्ट में जोड़ें')}
                  variant="secondary"
                  onPress={() => addToCart(ed.sku, 1)}
                  icon={<ShoppingCart size={15} color={colors.text} />}
                />
              )
            )}
            <Button
              title={
                campaign?.previewMode
                  ? t('View Edition Details (Opening Soon)', 'संस्करण विवरण देखें (जल्द शुरू)')
                  : t(`Reserve ${ed.editionLabelEn}`, `${ed.editionLabelHi} आरक्षित करें`)
              }
              variant={campaign?.previewMode ? 'secondary' : 'primary'}
              onPress={() => router.push(`/books/${ed.slug}` as any)}
              icon={<ArrowRight size={16} color={campaign?.previewMode ? colors.text : colors.accentText} />}
              accessibilityLabel={`Open ${ed.editionLabelEn} details`}
            />
            {ed.samplePdfUrl ? (
              <Button
                title={t('View Sample PDF', 'नमूना पीडीएफ देखें')}
                variant="secondary"
                onPress={() => Linking.openURL(ed.samplePdfUrl!)}
                icon={<FileText size={16} color={colors.text} />}
              />
            ) : null}
          </View>
        </View>
      </Card>
    );
  };

  return (
    <AppShell maxWidth={980}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <BookOpen size={20} color={colors.accent} />
              <Text style={[styles.eyebrow, { color: colors.accent }]}>
                {t('ASTRA PHYSICAL BOOKS • CONDITIONAL PREORDER', 'अस्त्रा भौतिक पुस्तकें • सशर्त प्रीऑर्डर')}
              </Text>
            </View>
            <Text
              accessibilityRole="header"
              style={[styles.pageTitle, { color: colors.text, fontFamily: typography.headingFamily }]}
            >
              {t(
                'UPSC Principal & Vice Principal Printed Guides',
                'यूपीएससी प्रधानाचार्य एवं उप-प्रधानाचार्य मुद्रित मार्गदर्शिका'
              )}
            </Text>
            <Text style={[styles.pageSub, { color: colors.muted }]}>
              {t(
                'Two separate physical printed editions (English & Hindi). This is a conditional preorder for a printed book, not a PDF download or subscription.',
                'दो अलग-अलग मुद्रित भौतिक संस्करण (अंग्रेज़ी और हिंदी)। यह छपी हुई किताब का सशर्त प्रीऑर्डर है, पीडीएफ या सब्सक्रिप्शन नहीं।'
              )}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button
              title={t(`Cart (${totalCopies})`, `कार्ट (${totalCopies})`)}
              variant={totalCopies > 0 ? 'primary' : 'secondary'}
              size="sm"
              onPress={() => router.push('/books/cart' as any)}
              icon={<ShoppingCart size={15} color={totalCopies > 0 ? colors.accentText : colors.text} />}
            />
            <Button
              title={t('My Book Orders', 'मेरे पुस्तक ऑर्डर')}
              variant="secondary"
              size="sm"
              onPress={() => router.push('/books/order' as any)}
              icon={<Package size={15} color={colors.text} />}
            />
          </View>
        </View>

        {/* Preorders Opening Soon / Sandbox Notice */}
        {campaign?.previewMode ? (
          <Card style={{ backgroundColor: colors.surface2, borderColor: colors.accent, marginBottom: 18 }}>
            <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 13 }}>
              {t('PREORDERS OPENING SOON', 'प्रीऑर्डर जल्द शुरू होंगे')}
            </Text>
            <Text style={{ color: colors.text, fontSize: 13.5, marginTop: 4, lineHeight: 20 }}>
              {t(
                'This is a physical book, not in stock yet. Shipping charges and delivery timelines will be announced before preorders open. Checkout is currently closed.',
                'यह एक छपी हुई भौतिक किताब है, अभी स्टॉक में उपलब्ध नहीं है। शिपिंग शुल्क और डिलीवरी की समय-सीमा प्रीऑर्डर शुरू होने से पहले घोषित की जाएगी। चेकआउट अभी बंद है।'
              )}
            </Text>
          </Card>
        ) : campaign?.sandboxMode ? (
          <Card style={{ backgroundColor: colors.surface2, borderColor: colors.accent, marginBottom: 18 }}>
            <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 13 }}>
              {t('SANDBOX TEST MODE ACTIVE', 'सैंडबॉक्स परीक्षण मोड सक्रिय')}
            </Text>
            <Text style={{ color: colors.text, fontSize: 13.5, marginTop: 4, lineHeight: 20 }}>
              {t(
                'Test-mode checkout is enabled for verification. Real payments and customer emails are disabled.',
                'परीक्षण के लिए सैंडबॉक्स चेकआउट सक्रिय है। वास्तविक भुगतान और ग्राहक ईमेल बंद हैं।'
              )}
            </Text>
          </Card>
        ) : null}

        {error ? (
          <Card style={{ borderColor: colors.danger, marginBottom: 16 }}>
            <Text style={{ color: colors.danger }}>{error}</Text>
          </Card>
        ) : null}

        {/* Two Separate Edition Cards */}
        <View style={[styles.editionsGrid, isWide && styles.editionsGridWide]}>
          {editions.map(renderEditionCard)}
        </View>

        {/* Core Preorder Terms & Target Scope */}
        <Card style={{ marginTop: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <ShieldCheck size={18} color={colors.accent} />
            <Text
              accessibilityRole="header"
              style={[styles.sectionTitle, { color: colors.text, fontFamily: typography.headingFamily }]}
            >
              {t('How Conditional Preorder Works', 'सशर्त प्रीऑर्डर कैसे काम करता है')}
            </Text>
          </View>
          <Text style={[styles.bodyText, { color: colors.text }]}>
            {t(
              `This is a preorder for a physical book, not an in-stock purchase. Pay ${depositStr} now to reserve a copy; it counts toward the ${priceStr} book price. We’ll invite you to pay the ${balanceStr} book balance if we reach our reservation target. We’ll print only if the fully paid target is met by the stated deadline. If the run does not go ahead, you’ll get a full refund of everything you paid to your original payment method.`,
              `यह छपी हुई किताब का प्रीऑर्डर है। किताब अभी उपलब्ध नहीं है। प्रति आरक्षित करने के लिए अभी ${depositStr} दें। यह राशि किताब की ${priceStr} की कीमत में से घटेगी। आरक्षण का लक्ष्य पूरा होने पर किताब के बाकी ${balanceStr} का भुगतान करने के लिए आपको सूचना मिलेगी। तय समय तक पूरे भुगतान का लक्ष्य पूरा होने पर ही छपाई होगी। अगर छपाई नहीं होती है, तो आपने जितनी राशि दी है, वह पूरी उसी भुगतान माध्यम में वापस की जाएगी।`
            )}
          </Text>
          <Text style={[styles.bodyText, { color: colors.muted, marginTop: 10 }]}>
            {isHindi ? scopeTextHi : scopeTextEn}
          </Text>
          <View style={styles.termsMetaGrid}>
            <Text style={[styles.metaLine, { color: colors.muted }]}>
              {t('Reservation closes (IST):', 'आरक्षण अंतिम तिथि (IST):')}{' '}
              <Text style={{ color: colors.text, fontWeight: '600' }}>
                {formatIstDate(campaign?.reservationDeadlineIst) || t('15 Dec 2026, 11:59 pm IST', '15 दिसम्बर 2026, रात 11:59 IST')}
              </Text>
            </Text>
            <Text style={[styles.metaLine, { color: colors.muted }]}>
              {t('Balance closes (IST):', 'शेष भुगतान अंतिम तिथि (IST):')}{' '}
              <Text style={{ color: colors.text, fontWeight: '600' }}>
                {formatIstDate(campaign?.balanceDeadlineIst) || t('To be confirmed with printer', 'प्रिंटर के साथ तय किया जाएगा')}
              </Text>
            </Text>
            <Text style={[styles.metaLine, { color: colors.muted }]}>
              {t('Shipping:', 'शिपिंग:')}{' '}
              <Text style={{ color: colors.text, fontWeight: '600' }}>
                {campaign?.shippingCoverage
                  ? `${campaign.shippingCoverage} (${campaign.shippingMode === 'pin_based' ? t('PIN-based quote at checkout', 'चेकआउट पर पिन कोड आधारित शुल्क') : formatPaise(campaign.shippingFlatPaise)})`
                  : t('Provisional — not yet finalized', 'अनंतिम — अभी तय नहीं')}
              </Text>
            </Text>
          </View>
        </Card>

        {/* Bilingual FAQ */}
        <Card style={{ marginTop: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <HelpCircle size={18} color={colors.accent} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: typography.headingFamily }]}>
              {t('Frequently Asked Questions', 'अक्सर पूछे जाने वाले प्रश्न')}
            </Text>
          </View>
          <View style={{ gap: 12 }}>
            <View>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
                {t('Is this a PDF or a printed physical book?', 'क्या यह पीडीएफ है या छपी हुई भौतिक किताब?')}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13.5, marginTop: 2, lineHeight: 19 }}>
                {t(
                  'It is a printed physical paperback/hardcopy book shipped to your address. It is separate from Astra app subscriptions and PDF notes.',
                  'यह आपके पते पर भेजी जाने वाली छपी हुई भौतिक किताब है। यह अस्त्रा ऐप सब्सक्रिप्शन और पीडीएफ नोट्स से अलग है।'
                )}
              </Text>
            </View>
            <View>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
                {t('Will I be charged the ₹450 balance automatically?', 'क्या ₹450 की शेष राशि अपने आप कट जाएगी?')}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13.5, marginTop: 2, lineHeight: 19 }}>
                {t(
                  'No. There are zero automatic charges. If the reservation target is reached, you will receive an invite to pay the balance via a separate checkout.',
                  'नहीं। कोई भी राशि अपने आप नहीं कटेगी। आरक्षण लक्ष्य पूरा होने पर आपको अलग चेकआउट लिंक से भुगतान करने के लिए सूचित किया जाएगा।'
                )}
              </Text>
            </View>
            <View>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
                {t('What happens if either target is missed?', 'यदि कोई भी लक्ष्य पूरा नहीं होता है तो क्या होगा?')}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13.5, marginTop: 2, lineHeight: 19 }}>
                {t(
                  'The affected print run will not proceed, and 100% of every captured rupee (deposit, any balance, and shipping) is refunded to your original payment method — never store credit.',
                  'संबंधित छपाई नहीं होगी और आपके द्वारा भुगतान की गई 100% राशि (आरक्षण, कोई भी शेष राशि और शिपिंग) आपके मूल भुगतान माध्यम में वापस कर दी जाएगी — स्टोर क्रेडिट नहीं।'
                )}
              </Text>
            </View>
          </View>
        </Card>
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  container: { paddingBottom: 48 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 18, flexWrap: 'wrap' },
  eyebrow: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.7 },
  pageTitle: { fontSize: 28, fontWeight: '700', lineHeight: 34 },
  pageSub: { fontSize: 14.5, lineHeight: 21, marginTop: 6 },
  editionsGrid: { gap: 16 },
  editionsGridWide: { flexDirection: 'row', alignItems: 'stretch' },
  editionCard: { padding: 16, gap: 14 },
  coverFrame: {
    width: '100%',
    aspectRatio: 0.75,
    maxHeight: 340,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  coverImage: { width: '100%', height: '100%' },
  cardBody: { gap: 8, flex: 1 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  skuText: { fontSize: 12, fontWeight: '600' },
  editionTitle: { fontSize: 20, fontWeight: '700', lineHeight: 26 },
  priceBox: { borderRadius: 10, borderWidth: 1, padding: 12, marginTop: 4 },
  priceMain: { fontSize: 24, fontWeight: '800' },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  sectionTitle: { fontSize: 19, fontWeight: '700' },
  bodyText: { fontSize: 14, lineHeight: 21 },
  termsMetaGrid: { marginTop: 12, gap: 6 },
  metaLine: { fontSize: 13 },
});
