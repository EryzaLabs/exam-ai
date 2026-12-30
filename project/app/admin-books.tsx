import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TextInput,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Download, RefreshCw, ShieldAlert } from 'lucide-react-native';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Pill from '@/components/chalkboard/Pill';
import Button from '@/components/chalkboard/Button';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { auth } from '@/services/firebaseConfig';
import {
  cancelAdminPrintRun,
  confirmEditionPrinting,
  dispatchBookReservation,
  fetchAdminBookDashboard,
  formatPaise,
  getAdminFulfillmentCsvUrl,
  retryBookRefund,
  triggerBookReconcile,
  updateAdminBookCampaign,
} from '@/services/book-service';

export default function AdminBooksScreen() {
  const { colors, typography } = useChalkboardTheme();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  // Editable form fields
  const [resDeadline, setResDeadline] = useState('');
  const [balDeadline, setBalDeadline] = useState('');
  const [cancelCutoff, setCancelCutoff] = useState('');
  const [shippingCoverage, setShippingCoverage] = useState('');
  const [refundWindow, setRefundWindow] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [enSampleUrl, setEnSampleUrl] = useState('');
  const [hiSampleUrl, setHiSampleUrl] = useState('');
  const [deliveryEst, setDeliveryEst] = useState('');
  const [courierInput, setCourierInput] = useState('');
  const [trackingInput, setTrackingInput] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const d = await fetchAdminBookDashboard();
      setData(d);
      const c = d.campaign;
      setResDeadline(c.reservationDeadlineIst || '');
      setBalDeadline(c.balanceDeadlineIst || '');
      setCancelCutoff(c.cancellationCutoffIst || '');
      setShippingCoverage(c.shippingCoverage || '');
      setRefundWindow(c.refundInitiationWindow || '');
      setContactEmail(c.contactEmail || '');
      setContactPhone(c.contactPhone || '');
      const en = (d.editions || []).find((e: any) => e.sku === 'ASTRA-PRINCIPAL-EN');
      const hi = (d.editions || []).find((e: any) => e.sku === 'ASTRA-PRINCIPAL-HI');
      setEnSampleUrl(en?.samplePdfUrl || '');
      setHiSampleUrl(hi?.samplePdfUrl || '');
    } catch (err: any) {
      setError(err?.message || 'Failed to load admin book dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveSettings = async (extra: Record<string, any> = {}) => {
    try {
      setSaving(true);
      setError(null);
      await updateAdminBookCampaign({
        reservationDeadlineIst: resDeadline || null,
        balanceDeadlineIst: balDeadline || null,
        cancellationCutoffIst: cancelCutoff || null,
        shippingCoverage: shippingCoverage || null,
        refundInitiationWindow: refundWindow || null,
        contactEmail: contactEmail || null,
        contactPhone: contactPhone || null,
        editions: {
          'ASTRA-PRINCIPAL-EN': { samplePdfUrl: enSampleUrl || null },
          'ASTRA-PRINCIPAL-HI': { samplePdfUrl: hiSampleUrl || null },
        },
        ...extra,
      });
      await load();
    } catch (err: any) {
      setError(err?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadCsv = async () => {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch(getAdminFulfillmentCsvUrl(), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const csv = await res.text();
      if (Platform.OS === 'web') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'astra-books-fulfillment.csv';
        a.click();
      }
    } catch (err: any) {
      setError(err?.message || 'Export failed');
    }
  };

  return (
    <AppShell maxWidth={1020}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.topBar}>
          <Button
            title="Admin Analytics"
            variant="secondary"
            size="sm"
            onPress={() => router.push('/admin-analytics' as any)}
            icon={<ArrowLeft size={15} color={colors.text} />}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              title="Reconcile"
              variant="secondary"
              size="sm"
              onPress={async () => {
                await triggerBookReconcile();
                await load();
              }}
              icon={<RefreshCw size={15} color={colors.text} />}
            />
            <Button
              title="Open Dynamic CMS"
              variant="secondary"
              size="sm"
              onPress={() => router.push('/admin-cms' as any)}
            />
            <Button
              title="Fulfillment CSV"
              variant="primary"
              size="sm"
              onPress={handleDownloadCsv}
              icon={<Download size={15} color={colors.accentText} />}
            />
          </View>
        </View>

        <Text style={[styles.title, { color: colors.text, fontFamily: typography.headingFamily }]}>
          Astra Book Preorders — Admin & Fulfillment
        </Text>

        {loading ? (
          <ActivityIndicator size="large" color={colors.accent} style={{ marginTop: 30 }} />
        ) : error ? (
          <Card style={{ borderColor: colors.danger, marginTop: 12 }}>
            <Text style={{ color: colors.danger }}>{error}</Text>
          </Card>
        ) : data ? (
          <View style={{ gap: 16, marginTop: 14 }}>
            {/* Counts Summary */}
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <Text style={[styles.secTitle, { color: colors.text }]}>Campaign Targets & Counts</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pill label={data.campaign.previewMode ? 'PREVIEW MODE' : 'SANDBOX ACTIVE'} variant="accent" />
                  <Pill label={data.termsLocked ? 'MONEY TERMS LOCKED' : 'TERMS EDITABLE'} variant="neutral" />
                  <Pill label={`SCOPE: ${data.campaign.thresholdScope.toUpperCase()}`} variant="neutral" />
                </View>
              </View>
              <View style={styles.countsRow}>
                {['ASTRA-PRINCIPAL-EN', 'ASTRA-PRINCIPAL-HI', 'combined'].map((key) => {
                  const c = data.counts[key];
                  return (
                    <View key={key} style={[styles.countBox, { backgroundColor: colors.surface2, borderColor: colors.line }]}>
                      <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>{key}</Text>
                      <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 4 }}>
                        {c?.paidReservations ?? 0} / {data.campaign.reservationTarget} reserved
                      </Text>
                      <Text style={{ color: colors.accent, fontSize: 14, fontWeight: '700' }}>
                        {c?.fullyPaidCopies ?? 0} / {data.campaign.fullyPaidTarget} fully paid
                      </Text>
                    </View>
                  );
                })}
              </View>
            </Card>

            {/* Campaign Controls & Terms */}
            <Card style={{ gap: 10 }}>
              <Text style={[styles.secTitle, { color: colors.text }]}>Campaign Terms & Dates (IST)</Text>
              <TextInput
                value={resDeadline}
                onChangeText={setResDeadline}
                placeholder="Reservation Deadline IST (e.g. 2026-12-31T23:59:59+05:30)"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
              />
              <TextInput
                value={balDeadline}
                onChangeText={setBalDeadline}
                placeholder="Balance Deadline IST (e.g. 2027-01-15T23:59:59+05:30)"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
              />
              <TextInput
                value={cancelCutoff}
                onChangeText={setCancelCutoff}
                placeholder="Cancellation Cutoff IST"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
              />
              <TextInput
                value={shippingCoverage}
                onChangeText={setShippingCoverage}
                placeholder="Shipping Coverage (e.g. All India PIN codes)"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
              />
              <TextInput
                value={refundWindow}
                onChangeText={setRefundWindow}
                placeholder="Refund Initiation Window (e.g. Within 24 hours)"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TextInput
                  value={contactEmail}
                  onChangeText={setContactEmail}
                  placeholder="Support Email"
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
                />
                <TextInput
                  value={contactPhone}
                  onChangeText={setContactPhone}
                  placeholder="Support Phone"
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
                />
              </View>
              <TextInput
                value={enSampleUrl}
                onChangeText={setEnSampleUrl}
                placeholder="English Edition Sample PDF URL (hidden if empty)"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
              />
              <TextInput
                value={hiSampleUrl}
                onChangeText={setHiSampleUrl}
                placeholder="Hindi Edition Sample PDF URL (hidden if empty)"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <Button title="Save Draft Terms" variant="secondary" loading={saving} onPress={() => handleSaveSettings()} />
                <Button
                  title={data.campaign.previewMode ? 'Open Sandbox Checkout' : 'Switch to Preview Mode'}
                  variant="primary"
                  loading={saving}
                  onPress={() =>
                    handleSaveSettings({
                      previewMode: !data.campaign.previewMode,
                      sandboxMode: true,
                      editions: {
                        'ASTRA-PRINCIPAL-EN': { status: data.campaign.previewMode ? 'open_for_reservations' : 'draft_preview' },
                        'ASTRA-PRINCIPAL-HI': { status: data.campaign.previewMode ? 'open_for_reservations' : 'draft_preview' },
                      },
                    })
                  }
                />
              </View>
            </Card>

            {/* Print Confirmation & Cancellation Safeguards */}
            <Card style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ShieldAlert size={18} color={colors.accent} />
                <Text style={[styles.secTitle, { color: colors.text }]}>Print Decision & Run Cancellation</Text>
              </View>
              <TextInput
                value={deliveryEst}
                onChangeText={setDeliveryEst}
                placeholder="Dispatch estimate (shown only after printing confirmed)"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <Button
                  title="Confirm EN Printing"
                  variant="primary"
                  size="sm"
                  onPress={async () => {
                    await confirmEditionPrinting('ASTRA-PRINCIPAL-EN', deliveryEst || undefined);
                    await load();
                  }}
                />
                <Button
                  title="Confirm HI Printing"
                  variant="primary"
                  size="sm"
                  onPress={async () => {
                    await confirmEditionPrinting('ASTRA-PRINCIPAL-HI', deliveryEst || undefined);
                    await load();
                  }}
                />
                <Button
                  title="Cancel All & Refund 100%"
                  variant="secondary"
                  size="sm"
                  onPress={async () => {
                    await cancelAdminPrintRun('ALL', 'admin_cancelled_run');
                    await load();
                  }}
                />
              </View>
            </Card>

            {/* Refunds Queue */}
            <Card style={{ gap: 8 }}>
              <Text style={[styles.secTitle, { color: colors.text }]}>
                Refunds ({data.refunds?.length || 0})
              </Text>
              {(data.refunds || []).map((rf: any) => (
                <View key={rf.id} style={[styles.rowItem, { borderColor: colors.line }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                      {rf.id} • {rf.reservationId} • {formatPaise(rf.amountPaise)}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      Status: {rf.status} • Reason: {rf.reason} {rf.lastError ? `• Error: ${rf.lastError}` : ''}
                    </Text>
                  </View>
                  {(rf.status === 'needs_review' || rf.status === 'failed') && (
                    <Button
                      title="Retry Refund"
                      variant="primary"
                      size="sm"
                      onPress={async () => {
                        await retryBookRefund(rf.id);
                        await load();
                      }}
                    />
                  )}
                </View>
              ))}
            </Card>

            {/* Reservations & Dispatch */}
            <Card style={{ gap: 8 }}>
              <Text style={[styles.secTitle, { color: colors.text }]}>
                Reservations ({data.reservations?.length || 0})
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={courierInput}
                  onChangeText={setCourierInput}
                  placeholder="Courier name (for dispatch)"
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
                />
                <TextInput
                  value={trackingInput}
                  onChangeText={setTrackingInput}
                  placeholder="Tracking number"
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]}
                />
              </View>
              {(data.reservations || []).map((r: any) => (
                <View key={r.id} style={[styles.rowItem, { borderColor: colors.line }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                      {r.id} • {r.sku} • {r.buyerName} ({r.pinCode})
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      Status: {r.status} • Paid: {formatPaise(r.totalPaidPaise)}
                    </Text>
                  </View>
                  {r.status === 'printing_confirmed' && (
                    <Button
                      title="Mark Dispatched"
                      variant="primary"
                      size="sm"
                      onPress={async () => {
                        await dispatchBookReservation(r.id, courierInput || 'India Post', trackingInput || 'TRACK001');
                        await load();
                      }}
                    />
                  )}
                </View>
              ))}
            </Card>

            {/* Sandbox Email Outbox & Audit Trail */}
            <Card style={{ gap: 8 }}>
              <Text style={[styles.secTitle, { color: colors.text }]}>
                Email Outbox ({data.emailOutbox?.length || 0}) & Audit Trail ({data.auditLogs?.length || 0})
              </Text>
              {(data.auditLogs || []).slice(0, 10).map((log: any) => (
                <Text key={log.id} style={{ color: colors.muted, fontSize: 12 }}>
                  [{log.createdAt}] {log.actorEmail || log.actorUid} → {log.action} ({log.targetId})
                </Text>
              ))}
            </Card>
          </View>
        ) : null}
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  container: { paddingBottom: 48 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 },
  title: { fontSize: 25, fontWeight: '700' },
  secTitle: { fontSize: 17, fontWeight: '800' },
  countsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  countBox: { flex: 1, minWidth: 180, borderRadius: 10, borderWidth: 1, padding: 12 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13.5 },
  rowItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderBottomWidth: 1, paddingVertical: 8 },
});
