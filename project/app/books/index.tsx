import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Image,
  ActivityIndicator,
  useWindowDimensions,
  Linking,
} from 'react-native';
import { router } from 'expo-router';
import { BookOpen, Download, FileText, ArrowRight, CheckCircle2, Calendar } from 'lucide-react-native';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Pill from '@/components/chalkboard/Pill';
import Button from '@/components/chalkboard/Button';
import { openInAppViewer } from '@/components/chalkboard/InAppViewerModal';
import { getCacheSync, readCache, setCache } from '@/lib/screen-cache';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { useLanguage } from '@/context/language-context';
import {
  DigitalBookCatalogResponse,
  DigitalBookEdition,
  fetchDigitalCatalog,
  formatPaise,
  resolveBookAssetUrl,
} from '@/services/book-service';

export default function BooksStorefrontScreen() {
  const { colors, typography } = useChalkboardTheme();
  const { t, isHindi } = useLanguage();
  const { width } = useWindowDimensions();
  const isWide = width >= 760;

  const cachedCatalogInit = getCacheSync<DigitalBookCatalogResponse>('books:digital-catalog');
  const [loading, setLoading] = useState(!cachedCatalogInit);
  const [error, setError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<DigitalBookCatalogResponse | null>(cachedCatalogInit);

  useEffect(() => {
    if (!getCacheSync('books:digital-catalog')) {
      readCache<DigitalBookCatalogResponse>('books:digital-catalog').then((disk) => {
        if (disk) {
          setCatalog(disk);
          setLoading(false);
        }
      });
    }
    fetchDigitalCatalog()
      .then((res) => {
        setCatalog(res);
        setCache('books:digital-catalog', res);
      })
      .catch((err) => {
        if (!getCacheSync('books:digital-catalog')) {
          setError(err?.message || 'Unable to load digital books');
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <AppShell>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={{ color: colors.muted, marginTop: 10 }}>
            {t('Loading Astra Digital Books...', 'अस्त्रा डिजिटल पुस्तकें लोड हो रही हैं...')}
          </Text>
        </View>
      </AppShell>
    );
  }

  const editions = catalog?.editions || [];
  const defaultPriceStr = catalog ? formatPaise(catalog.pricePaise) : '';

  const renderEditionCard = (ed: DigitalBookEdition) => {
    const title = isHindi ? ed.titleHi : ed.titleEn;
    const subtitle = isHindi ? ed.subtitleHi : ed.subtitleEn;
    const label = isHindi ? ed.editionLabelHi : ed.editionLabelEn;
    const highlights = isHindi ? ed.highlightsHi : ed.highlightsEn;
    const edPricePaise = typeof ed.pricePaise === 'number' ? ed.pricePaise : catalog?.pricePaise ?? 0;
    const edMrpPaise = typeof ed.mrpPaise === 'number' ? ed.mrpPaise : catalog?.mrpPaise ?? 0;
    const priceStr = ed.isFree || edPricePaise === 0 ? t('FREE', 'निःशुल्क') : formatPaise(edPricePaise);
    const mrpStr = edMrpPaise > 0 ? formatPaise(edMrpPaise) : '';
    const pctOff =
      edMrpPaise > edPricePaise && edPricePaise > 0
        ? Math.round(((edMrpPaise - edPricePaise) / edMrpPaise) * 100)
        : 0;

    return (
      <Card
        key={ed.sku}
        style={isWide ? { ...styles.editionCard, flex: 1 } : styles.editionCard}
      >
        <View style={[styles.coverFrame, { backgroundColor: colors.surface2, borderColor: colors.line }]}>
          <Image
            source={{ uri: resolveBookAssetUrl(ed.coverImagePath) }}
            style={styles.coverImage}
            resizeMode="contain"
            accessibilityLabel={`${ed.editionLabelEn} cover`}
          />
        </View>

        <View style={styles.cardBody}>
          <View style={styles.badgeRow}>
            <Pill label={t('DIGITAL PDF • INSTANT', 'डिजिटल PDF • तुरंत डाउनलोड')} variant="accent" />
            <Pill label={label} variant="neutral" />
            {ed.isNew ? <Pill label={t('NEW', 'नया')} variant="accent" /> : null}
          </View>

          <Text style={[styles.metaText, { color: colors.muted }]}>
            {ed.pageCount} {t('pages', 'पृष्ठ')} • {ed.editionYear || 2027} {t('Revision Edition', 'रिवीजन संस्करण')}
          </Text>

          <Text style={[styles.editionTitle, { color: colors.text, fontFamily: typography.headingFamily }]}>
            {title}
          </Text>

          <Text style={{ color: colors.muted, fontSize: 13.5, lineHeight: 20 }}>
            {subtitle}
          </Text>

          <View style={[styles.priceBox, { backgroundColor: colors.surface2, borderColor: colors.line }]}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
              <Text style={[styles.priceMain, { color: colors.text }]}>{priceStr}</Text>
              {edMrpPaise > edPricePaise && mrpStr ? (
                <Text style={{ fontSize: 15, fontWeight: '600', color: colors.muted, textDecorationLine: 'line-through' }}>
                  MRP {mrpStr}
                </Text>
              ) : null}
              {pctOff > 0 ? <Pill label={t(`${pctOff}% OFF`, `${pctOff}% छूट`)} variant="accent" /> : null}
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.muted }}>
                {t('one-time • instant PDF download', 'एक बार भुगतान • तुरंत PDF डाउनलोड')}
              </Text>
            </View>
            <View style={{ marginTop: 8, gap: 5 }}>
              {highlights.slice(0, 3).map((item, idx) => (
                <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={14} color={colors.accent} />
                  <Text style={{ color: colors.text, fontSize: 12.5, flex: 1 }}>{item}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.cardActions}>
            <Button
              title={t(`Buy ${ed.editionLabelEn} • ${priceStr}`, `${ed.editionLabelHi} खरीदें • ${priceStr}`)}
              variant="primary"
              onPress={() => router.push(`/books/${ed.slug}` as any)}
              icon={<ArrowRight size={16} color={colors.accentText} />}
              accessibilityLabel={`Buy ${ed.editionLabelEn}`}
            />
            {ed.samplePdfUrl ? (
              <Button
                title={t('Preview Free Sample PDF', 'निःशुल्क नमूना PDF देखें')}
                variant="secondary"
                onPress={() =>
                  openInAppViewer({
                    url: resolveBookAssetUrl(ed.samplePdfUrl),
                    title: `${ed.editionLabelEn} Sample`,
                    type: 'pdf',
                  })
                }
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
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <BookOpen size={20} color={colors.accent} />
              <Text style={[styles.eyebrow, { color: colors.accent }]}>
                {t('ASTRA DIGITAL BOOKS • 2027 EDITION', 'अस्त्रा डिजिटल पुस्तकें • 2027 संस्करण')}
              </Text>
            </View>
            <Text
              accessibilityRole="header"
              style={[styles.pageTitle, { color: colors.text, fontFamily: typography.headingFamily }]}
            >
              {t(
                'Principal & VP Compact Revision Guides',
                'प्रधानाचार्य एवं उप-प्रधानाचार्य कॉम्पैक्ट रिवीजन गाइड'
              )}
            </Text>
            <Text style={[styles.pageSub, { color: colors.muted }]}>
              {t(
                `Best for last-minute focused revision — includes a complete 10-Day Study Plan. Instant PDF downloads${defaultPriceStr ? ` starting from ${defaultPriceStr}` : ''}.`,
                `तेज़ और सटीक रिवीजन के लिए सर्वोत्तम — 10-दिवसीय अध्ययन योजना शामिल। तुरंत PDF डाउनलोड${defaultPriceStr ? ` ${defaultPriceStr} से शुरू` : ''}।`
              )}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button
              title={t('My Books', 'मेरी पुस्तकें')}
              variant="secondary"
              size="sm"
              onPress={() => router.push('/books/order' as any)}
              icon={<Download size={15} color={colors.text} />}
            />
          </View>
        </View>

        {error ? (
          <Card style={{ borderColor: colors.danger, marginBottom: 16 }}>
            <Text style={{ color: colors.danger }}>{error}</Text>
          </Card>
        ) : null}

        <View style={[styles.editionsGrid, isWide && styles.editionsGridWide]}>
          {editions.map(renderEditionCard)}
        </View>

        <Card style={{ marginTop: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Calendar size={18} color={colors.accent} />
            <Text style={[styles.sectionTitle, { color: colors.text, fontFamily: typography.headingFamily }]}>
              {t('Built for Fast 10-Day Revision', '10 दिनों के तेज़ रिवीजन के लिए तैयार')}
            </Text>
          </View>
          <Text style={[styles.bodyText, { color: colors.muted }]}>
            {t(
              'Both digital editions are compact, distraction-free PDFs designed specifically for quick revision before the Principal & Vice-Principal exam. Follow the built-in 10-Day Study Plan, download immediately after payment, and access your copy anytime from My Books.',
              'दोनों डिजिटल संस्करण प्रधानाचार्य और उप-प्रधानाचार्य परीक्षा से पहले तेज़ रिवीजन के लिए बनाए गए हैं। 10-दिवसीय अध्ययन योजना का पालन करें, भुगतान के तुरंत बाद PDF डाउनलोड करें, और My Books से कभी भी एक्सेस करें।'
            )}
          </Text>
        </Card>
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  container: { paddingBottom: 48 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 20 },
  eyebrow: { fontSize: 12, fontWeight: '800', letterSpacing: 0.7 },
  pageTitle: { fontSize: 28, fontWeight: '800', lineHeight: 34, marginBottom: 6 },
  pageSub: { fontSize: 14.5, lineHeight: 21, maxWidth: 680 },
  editionsGrid: { gap: 18 },
  editionsGridWide: { flexDirection: 'row', alignItems: 'stretch' },
  editionCard: { padding: 16, gap: 14 },
  coverFrame: { height: 320, borderRadius: 12, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 10 },
  coverImage: { width: '100%', height: '100%' },
  cardBody: { flex: 1, gap: 10 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaText: { fontSize: 12.5, fontWeight: '600' },
  editionTitle: { fontSize: 19, fontWeight: '800', lineHeight: 25 },
  priceBox: { borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 2 },
  priceMain: { fontSize: 26, fontWeight: '800' },
  cardActions: { gap: 8, marginTop: 6 },
  sectionTitle: { fontSize: 17, fontWeight: '800' },
  bodyText: { fontSize: 14, lineHeight: 21 },
});
