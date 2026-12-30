import React from 'react';
import { Image, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Megaphone, ArrowRight } from 'lucide-react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { useLanguage } from '@/context/language-context';
import { DigitalBookEdition, formatPaise, resolveBookAssetUrl } from '@/services/book-service';
import type { HomepageSectionConfig, RemoteBanner } from '@/context/app-config-context';
import { canInitiateCheckout, isCheckoutRoute } from '@/config/checkout-policy';
import Card from '@/components/chalkboard/Card';
import Pill from '@/components/chalkboard/Pill';
import Button from '@/components/chalkboard/Button';

export const SUPPORTED_HOME_SECTION_TYPES = new Set([
  'announcement_strip',
  'hero_banner',
  'book_carousel',
  'promo_card',
]);

function navigateSafely(route?: string) {
  if (!route) return;
  const trimmed = route.trim();
  if (isCheckoutRoute(trimmed) && !canInitiateCheckout()) {
    return;
  }
  if (trimmed.startsWith('https://')) {
    Linking.openURL(trimmed).catch(() => {});
  } else if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('..')) {
    router.push(trimmed as any);
  }
}

export function RemoteAnnouncementStrip({ banners }: { banners: RemoteBanner[] }) {
  const { colors, radii } = useChalkboardTheme();
  const { isHindi } = useLanguage();
  if (!banners || banners.length === 0) return null;

  return (
    <View style={{ gap: 8, marginBottom: 14 }}>
      {banners.map((b) => {
        const isWarn = b.severity === 'warning';
        return (
          <View
            key={b.id}
            style={[
              styles.banner,
              {
                backgroundColor: isWarn ? colors.dangerBg : colors.surface2,
                borderColor: isWarn ? colors.danger : colors.accent,
                borderRadius: radii.button,
              },
            ]}
          >
            <Megaphone size={16} color={isWarn ? colors.danger : colors.accent} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                {isHindi ? b.titleHi || b.titleEn : b.titleEn}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 1 }}>
                {isHindi ? b.messageHi || b.messageEn : b.messageEn}
              </Text>
            </View>
            {b.ctaRoute ? (
              <TouchableOpacity onPress={() => navigateSafely(b.ctaRoute)}>
                <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 12.5 }}>
                  {isHindi ? b.ctaLabelHi || b.ctaLabelEn || 'Open' : b.ctaLabelEn || 'Open'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

export function DynamicBookCarousel({
  books,
  title,
  subtitle,
}: {
  books: DigitalBookEdition[];
  title?: string;
  subtitle?: string;
}) {
  const { colors, typography, radii } = useChalkboardTheme();
  const { isHindi, t } = useLanguage();
  if (!books || books.length === 0) return null;

  return (
    <Card
      style={{
        marginBottom: 20,
        borderColor: colors.accent,
        borderWidth: 1.5,
        backgroundColor: colors.surface,
      }}
    >
      <View style={styles.carouselHeader}>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontSize: 15.5,
              fontWeight: '700',
              color: colors.text,
              fontFamily: typography.headingFamily,
            }}
          >
            {title || t('Astra Digital Revision Books', 'अस्त्रा डिजिटल रिवीजन पुस्तकें')}
          </Text>
          {subtitle ? (
            <Text style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>{subtitle}</Text>
          ) : null}
        </View>
        <TouchableOpacity onPress={() => router.push('/books' as any)} style={styles.viewAllBtn}>
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 12.5 }}>
            {t('View All', 'सभी देखें')}
          </Text>
          <ArrowRight size={13} color={colors.accent} />
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {books.map((book) => {
          const pctOff =
            book.mrpPaise > book.pricePaise && book.mrpPaise > 0
              ? Math.round(((book.mrpPaise - book.pricePaise) / book.mrpPaise) * 100)
              : 0;
          return (
            <TouchableOpacity
              key={book.sku}
              activeOpacity={0.85}
              onPress={() => router.push(`/books/${encodeURIComponent(book.slug)}` as any)}
              style={[
                styles.bookCard,
                {
                  backgroundColor: colors.surface2,
                  borderColor: colors.line,
                  borderRadius: radii.button,
                },
              ]}
            >
              <Image
                source={{ uri: resolveBookAssetUrl(book.coverImagePath) }}
                style={styles.bookCover}
                resizeMode="cover"
                accessibilityLabel={book.titleEn}
              />
              <View style={{ padding: 10, gap: 4 }}>
                <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                  {book.isNew ? <Pill label={t('NEW', 'नया')} variant="accent" /> : null}
                  {book.examId ? <Pill label={book.examId.toUpperCase()} variant="neutral" /> : null}
                </View>
                <Text
                  style={{ color: colors.text, fontWeight: '700', fontSize: 12.5, lineHeight: 17 }}
                  numberOfLines={2}
                >
                  {isHindi ? book.editionLabelHi || book.titleHi : book.editionLabelEn || book.titleEn}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>
                  {book.pageCount} pp · PDF
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
                  <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 14.5 }}>
                    {book.isFree || book.pricePaise === 0 ? t('FREE', 'निःशुल्क') : formatPaise(book.pricePaise)}
                  </Text>
                  {book.mrpPaise > book.pricePaise && book.pricePaise > 0 ? (
                    <Text style={{ color: colors.muted, fontSize: 11, textDecorationLine: 'line-through' }}>
                      {formatPaise(book.mrpPaise)}
                    </Text>
                  ) : null}
                  {pctOff > 0 ? (
                    <Text style={{ color: colors.success, fontSize: 10.5, fontWeight: '700' }}>
                      {pctOff}% OFF
                    </Text>
                  ) : null}
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </Card>
  );
}

export function RemotePromoCard({ section }: { section: HomepageSectionConfig }) {
  const { colors, typography } = useChalkboardTheme();
  const { isHindi } = useLanguage();
  return (
    <Card style={{ marginBottom: 16, gap: 8, borderColor: colors.line }}>
      {section.badgeEn ? (
        <Pill label={isHindi ? section.badgeHi || section.badgeEn : section.badgeEn} variant="accent" />
      ) : null}
      <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700', fontFamily: typography.headingFamily }}>
        {isHindi ? section.titleHi || section.titleEn : section.titleEn}
      </Text>
      {section.subtitleEn ? (
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
          {isHindi ? section.subtitleHi || section.subtitleEn : section.subtitleEn}
        </Text>
      ) : null}
      {section.ctaRoute ? (
        <Button
          title={isHindi ? section.ctaLabelHi || section.ctaLabelEn || 'Open' : section.ctaLabelEn || 'Open'}
          variant="primary"
          size="sm"
          onPress={() => navigateSafely(section.ctaRoute)}
          style={{ alignSelf: 'flex-start', marginTop: 4 }}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
  carouselHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bookCard: {
    width: 152,
    borderWidth: 1,
    overflow: 'hidden',
  },
  bookCover: {
    width: '100%',
    height: 196,
    backgroundColor: '#16241f',
  },
});
