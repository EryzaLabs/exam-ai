import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Linking,
  AppState,
  AppStateStatus,
} from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, BookOpen, Download, RefreshCw } from 'lucide-react-native';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Pill from '@/components/chalkboard/Pill';
import Button from '@/components/chalkboard/Button';
import { openInAppViewer } from '@/components/chalkboard/InAppViewerModal';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { useLanguage } from '@/context/language-context';
import {
  DigitalBookOrderPublic,
  fetchMyDigitalOrders,
  formatIstDate,
  formatPaise,
  getDigitalDownloadUrl,
} from '@/services/book-service';

export default function BookOrderScreen() {
  const { id, token } = useLocalSearchParams<{ id?: string; token?: string }>();
  const { colors, typography } = useChalkboardTheme();
  const { t, isHindi } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<DigitalBookOrderPublic[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    try {
      setError(null);
      const res = await fetchMyDigitalOrders({
        id: id ? String(id) : undefined,
        token: token ? String(token) : undefined,
      });
      setOrders(res.orders || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load your books');
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  useFocusEffect(
    useCallback(() => {
      loadOrders();
    }, [loadOrders])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') loadOrders();
    });
    return () => sub.remove();
  }, [loadOrders]);

  return (
    <AppShell maxWidth={860}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <TouchableOpacity onPress={() => router.push('/books' as any)} style={styles.backRow}>
          <ArrowLeft size={16} color={colors.muted} />
          <Text style={{ color: colors.muted, fontSize: 13.5, fontWeight: '600' }}>
            {t('Back to Digital Books', 'डिजिटल पुस्तकों पर वापस जाएँ')}
          </Text>
        </TouchableOpacity>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <BookOpen size={20} color={colors.accent} />
            <Text style={[styles.title, { color: colors.text, fontFamily: typography.headingFamily }]}>
              {t('My Digital Books', 'मेरी डिजिटल पुस्तकें')}
            </Text>
          </View>
          <Button
            title={t('Refresh', 'रिफ़्रेश')}
            variant="secondary"
            size="sm"
            onPress={() => {
              setLoading(true);
              loadOrders();
            }}
            icon={<RefreshCw size={14} color={colors.text} />}
          />
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : error ? (
          <Card style={{ borderColor: colors.danger }}>
            <Text style={{ color: colors.danger }}>{error}</Text>
          </Card>
        ) : orders.length === 0 ? (
          <Card style={{ gap: 12, alignItems: 'flex-start' }}>
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>
              {t('No digital books found for this account.', 'इस खाते के लिए कोई डिजिटल पुस्तक नहीं मिली।')}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13.5 }}>
              {t(
                'Sign in with the email you used at checkout, or browse our Digital Revision Guides.',
                'खरीदते समय उपयोग किए गए ईमेल से साइन इन करें, या हमारे डिजिटल रिवीजन गाइड देखें।'
              )}
            </Text>
            <Button
              title={t('Browse Digital Books', 'डिजिटल पुस्तकें देखें')}
              variant="primary"
              onPress={() => router.push('/books' as any)}
            />
          </Card>
        ) : (
          <View style={{ gap: 14 }}>
            {orders.map((ord) => (
              <Card key={ord.id} style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <Text style={{ color: colors.text, fontSize: 14.5, fontWeight: '800' }}>
                    {t('Order', 'ऑर्डर')}: {ord.id}
                  </Text>
                  <Pill
                    label={ord.status === 'paid' ? t('PAID • READY', 'भुगतान पूर्ण • तैयार') : ord.status.toUpperCase()}
                    variant={ord.status === 'paid' ? 'accent' : 'neutral'}
                  />
                </View>

                <Text style={{ color: colors.muted, fontSize: 13 }}>
                  {formatPaise(ord.amountPaise)} • {ord.email} • {formatIstDate(ord.paidAt || ord.createdAt) || ord.createdAt}
                </Text>

                {ord.status === 'paid' && ord.downloads.length > 0 ? (
                  <View style={{ gap: 8, marginTop: 4 }}>
                    {ord.downloads.map((dl) => {
                      const dlUrl = getDigitalDownloadUrl(dl.downloadPath);
                      const viewUrl = `${dlUrl}${dlUrl.includes('?') ? '&' : '?'}inline=1`;
                      return (
                        <View key={dl.sku} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                          <Button
                            title={t(
                              `Download ${dl.labelEn} (${dl.pageCount} pp PDF)`,
                              `${dl.labelHi} डाउनलोड करें (${dl.pageCount} पृष्ठ)`
                            )}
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
                            icon={<BookOpen size={16} color={colors.text} />}
                          />
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </Card>
            ))}
          </View>
        )}
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  center: { padding: 40, alignItems: 'center', justifyContent: 'center' },
  container: { paddingBottom: 48 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  title: { fontSize: 24, fontWeight: '800' },
});
