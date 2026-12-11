import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Package, RefreshCw, ShieldCheck } from 'lucide-react-native';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Pill from '@/components/chalkboard/Pill';
import Button from '@/components/chalkboard/Button';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { useLanguage } from '@/context/language-context';
import { useAuth } from '@/context/auth-context';
import {
  cancelBookOrder,
  createBookBalanceOrder,
  fetchBookOrderById,
  fetchMyBookOrders,
  formatPaise,
  verifyBookPayment,
} from '@/services/book-service';

export default function BookOrderStatusScreen() {
  const { id, token } = useLocalSearchParams<{ id?: string; token?: string }>();
  const { colors, typography } = useChalkboardTheme();
  const { t, isHindi } = useLanguage();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      if (id) {
        const order = await fetchBookOrderById(String(id), token ? String(token) : undefined);
        setOrders(order ? [order] : []);
      } else if (user) {
        const list = await fetchMyBookOrders();
        setOrders(list);
      } else {
        setOrders([]);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load book order');
    } finally {
      setLoading(false);
    }
  }, [id, token, user]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handlePayBalance = async (order: any) => {
    try {
      setActingId(order.id);
      const balOrder = await createBookBalanceOrder(order.id, token ? String(token) : undefined);
      if (Platform.OS === 'web' && (window as any).Razorpay) {
        const rzp = new (window as any).Razorpay({
          key: balOrder.keyId,
          amount: balOrder.amountPaise,
          currency: balOrder.currency,
          name: 'Astra Exam AI Books',
          description: `${order.sku} — Book Balance & Shipping`,
          order_id: balOrder.orderId,
          prefill: { name: order.buyerName, email: order.email, contact: order.phone },
          handler: async (resp: any) => {
            await verifyBookPayment({
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            await loadOrders();
          },
        });
        rzp.open();
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to initiate balance checkout');
    } finally {
      setActingId(null);
    }
  };

  const handleCancel = async (order: any) => {
    try {
      setActingId(order.id);
      await cancelBookOrder(order.id, token ? String(token) : undefined);
      await loadOrders();
    } catch (err: any) {
      setError(err?.message || 'Unable to cancel reservation');
    } finally {
      setActingId(null);
    }
  };

  return (
    <AppShell maxWidth={860}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Button
            title={t('Back to Books', 'पुस्तकों पर वापस जाएं')}
            variant="secondary"
            size="sm"
            onPress={() => router.push('/books' as any)}
            icon={<ArrowLeft size={15} color={colors.text} />}
          />
          <Button
            title={t('Refresh', 'रिफ्रेश')}
            variant="secondary"
            size="sm"
            onPress={loadOrders}
            icon={<RefreshCw size={15} color={colors.text} />}
          />
        </View>

        <Text style={[styles.title, { color: colors.text, fontFamily: typography.headingFamily }]}>
          {t('Book Preorder Status & Receipt', 'पुस्तक प्रीऑर्डर स्थिति और रसीद')}
        </Text>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : error ? (
          <Card style={{ borderColor: colors.danger, marginTop: 14 }}>
            <Text style={{ color: colors.danger }}>{error}</Text>
          </Card>
        ) : orders.length === 0 ? (
          <Card style={{ marginTop: 14 }}>
            <Text style={{ color: colors.muted, fontSize: 14 }}>
              {user
                ? t('You have no book preorders yet.', 'आपका अभी कोई पुस्तक प्रीऑर्डर नहीं है।')
                : t(
                    'Please sign in with your account or open the signed order link sent to your email.',
                    'कृपया अपने खाते से साइन इन करें या ईमेल में भेजे गए सुरक्षित ऑर्डर लिंक को खोलें।'
                  )}
            </Text>
          </Card>
        ) : (
          <View style={{ gap: 16, marginTop: 14 }}>
            {orders.map((ord) => {
              const statusText = isHindi ? ord.statusLabel?.hi : ord.statusLabel?.en;
              const snap = ord.termsSnapshot || {};
              const canPayBalance = ord.status === 'balance_due';
              const canCancel = ['awaiting_payment', 'reservation_confirmed', 'balance_due'].includes(ord.status);

              return (
                <Card key={ord.id} style={{ gap: 10 }}>
                  <View style={styles.cardTop}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Package size={18} color={colors.accent} />
                      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>
                        {ord.sku} • {ord.id}
                      </Text>
                    </View>
                    <Pill label={statusText || ord.status} variant="accent" />
                  </View>

                  <Text style={{ color: colors.muted, fontSize: 13 }}>
                    {t('Edition:', 'संस्करण:')}{' '}
                    <Text style={{ color: colors.text, fontWeight: '600' }}>
                      {isHindi ? ord.edition?.titleHi : ord.edition?.titleEn}
                    </Text>
                  </Text>

                  <View style={[styles.receiptBox, { backgroundColor: colors.surface2, borderColor: colors.line }]}>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13.5 }}>
                      {t('Payment Receipt Summary', 'भुगतान रसीद सारांश')}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 13, marginTop: 4 }}>
                      {t('Book Price:', 'पुस्तक मूल्य:')} {formatPaise(ord.bookPricePaise)} •{' '}
                      {t('Shipping:', 'शिपिंग:')} {formatPaise(ord.shippingPaise)}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 13 }}>
                      {t('Deposit Paid:', 'जमा आरक्षण राशि:')} {formatPaise(ord.depositPaidPaise)} •{' '}
                      {t('Balance Paid:', 'जमा शेष राशि:')} {formatPaise(ord.balancePaidPaise)} •{' '}
                      {t('Total Paid:', 'कुल भुगतान:')} {formatPaise(ord.totalPaidPaise)}
                    </Text>
                    {ord.trackingNumber ? (
                      <Text style={{ color: colors.success, fontSize: 13, fontWeight: '700', marginTop: 4 }}>
                        {t('Dispatched:', 'डिस्पैच:')} {ord.courierName || 'Courier'} • {ord.trackingNumber}
                      </Text>
                    ) : null}
                  </View>

                  {/* Accepted Terms Snapshot Repeated in Receipt */}
                  <View style={[styles.receiptBox, { backgroundColor: colors.surface2, borderColor: colors.line }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <ShieldCheck size={14} color={colors.accent} />
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12.5 }}>
                        {t(`Accepted Preorder Terms (v${snap.version || 1})`, `स्वीकृत प्रीऑर्डर शर्तें (v${snap.version || 1})`)}
                      </Text>
                    </View>
                    <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4, lineHeight: 18 }}>
                      {t(
                        'Conditional physical book preorder. Printing happens only if the fully paid target is met. Full 100% refund to original payment method if the run does not proceed.',
                        'यह छपी हुई किताब का सशर्त प्रीऑर्डर है। पूरे भुगतान का लक्ष्य पूरा होने पर ही छपाई होगी। छपाई न होने पर 100% राशि मूल भुगतान माध्यम में वापस की जाएगी।'
                      )}
                    </Text>
                  </View>

                  {Array.isArray(ord.refunds) && ord.refunds.length > 0 && (
                    <View style={{ gap: 4 }}>
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                        {t('Refund Records', 'रिफंड विवरण')}
                      </Text>
                      {ord.refunds.map((rf: any) => (
                        <Text key={rf.id} style={{ color: colors.muted, fontSize: 12.5 }}>
                          {rf.id}: {formatPaise(rf.amountPaise)} • {rf.status.toUpperCase()}
                          {rf.gatewayRefundId ? ` (${rf.gatewayRefundId})` : ''}
                        </Text>
                      ))}
                    </View>
                  )}

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    {canPayBalance && (
                      <Button
                        title={t(
                          `Pay Balance ${formatPaise(ord.balancePaise + ord.shippingPaise)}`,
                          `शेष ${formatPaise(ord.balancePaise + ord.shippingPaise)} का भुगतान करें`
                        )}
                        variant="primary"
                        loading={actingId === ord.id}
                        onPress={() => handlePayBalance(ord)}
                      />
                    )}
                    {canCancel && (
                      <Button
                        title={t('Cancel Reservation & Refund', 'आरक्षण रद्द करें और रिफंड लें')}
                        variant="secondary"
                        loading={actingId === ord.id}
                        onPress={() => handleCancel(ord)}
                      />
                    )}
                  </View>
                </Card>
              );
            })}
          </View>
        )}
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  container: { paddingBottom: 48 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  title: { fontSize: 25, fontWeight: '700' },
  center: { padding: 40, alignItems: 'center' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  receiptBox: { borderRadius: 10, borderWidth: 1, padding: 12 },
});
