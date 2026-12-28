import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, BarChart2, RefreshCw, TrendingUp, Users, IndianRupee, Check, X } from 'lucide-react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { fetchAnalyticsSummary } from '@/services/analytics-service';
import { auth } from '@/services/firebaseConfig';
import { useAuth } from '@/context/auth-context';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Chip from '@/components/chalkboard/Chip';
import Pill from '@/components/chalkboard/Pill';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/api';

export default function AdminAnalyticsScreen() {
  const { colors, typography } = useChalkboardTheme();
  const { user, isLoading: authLoading } = useAuth();
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);
  const [upiClaims, setUpiClaims] = useState<any[]>([]);
  const [actingClaimId, setActingClaimId] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchAnalyticsSummary(days);
      setData(res);

      await auth.authStateReady?.().catch(() => {});
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) {
        const claimsRes = await fetch(`${API_BASE_URL}/payment/manual-claims`, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (claimsRes.ok) {
          const claimsJson = await claimsRes.json();
          setUpiClaims(claimsJson?.claims || []);
        }
      }
    } catch (e: any) {
      setError(e?.message || 'Unable to load analytics summary');
    } finally {
      setLoading(false);
    }
  }, [days]);

  const handleClaimAction = async (claimId: string, action: 'approve' | 'reject') => {
    try {
      setActingClaimId(claimId);
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch(`${API_BASE_URL}/payment/manual-claims/${claimId}/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        await loadSummary();
      }
    } finally {
      setActingClaimId(null);
    }
  };

  useEffect(() => {
    if (!authLoading) {
      loadSummary();
    }
  }, [authLoading, user?.uid, loadSummary]);

  const fmtPct = (v: number | null | undefined) =>
    typeof v === 'number' ? `${v}%` : 'Unavailable';

  const m = data?.metrics || {};
  const c = data?.conversions || {};
  const p = data?.platform || {};

  return (
    <AppShell maxWidth={960}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft size={16} color={colors.muted} />
            <Text style={[styles.backText, { color: colors.muted }]}>Back</Text>
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              onPress={() => router.push('/admin-books' as any)}
              style={[styles.refreshBtn, { backgroundColor: colors.surface, borderColor: colors.accent }]}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.accent }}>Books</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={loadSummary}
              style={[styles.refreshBtn, { backgroundColor: colors.surface, borderColor: colors.line }]}
            >
              <RefreshCw size={14} color={colors.text} />
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.text }}>Refresh</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.headerBlock}>
          <Pill label="INTERNAL GROWTH INTELLIGENCE" variant="accent" />
          <Text
            style={[
              styles.title,
              {
                color: colors.text,
                fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
              },
            ]}
          >
            Acquisition & Conversion Funnel
          </Text>
          <View style={styles.filterRow}>
            <Chip label="Last 7 Days" active={days === 7} onPress={() => setDays(7)} />
            <Chip label="Last 30 Days" active={days === 30} onPress={() => setDays(30)} />
            <Chip label="Last 90 Days" active={days === 90} onPress={() => setDays(90)} />
          </View>
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : error ? (
          <Card>
            <Text style={{ color: colors.danger, fontSize: 14 }}>{error}</Text>
          </Card>
        ) : (
          <>
            {/* Live Platform & User Activity KPIs */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Live Platform Analytics
              </Text>
              <TouchableOpacity
                onPress={() => router.push('/admin-reports' as any)}
                style={[styles.refreshBtn, { backgroundColor: colors.surface, borderColor: colors.line }]}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.accent }}>
                  Question Reports →
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.kpiGrid}>
              <Card style={styles.kpiCard}>
                <Users size={16} color={colors.success} />
                <Text style={[styles.kpiVal, { color: colors.text }]}>
                  {p.activeUsers24h ?? 0}
                </Text>
                <Text style={[styles.kpiLbl, { color: colors.muted }]}>
                  Active Users (24h) · 7d: {p.activeUsers7d ?? 0} · 30d: {p.activeUsers30d ?? 0}
                </Text>
              </Card>

              <Card style={styles.kpiCard}>
                <Users size={16} color={colors.accent} />
                <Text style={[styles.kpiVal, { color: colors.text }]}>
                  {p.totalUsers ?? 0}
                </Text>
                <Text style={[styles.kpiLbl, { color: colors.muted }]}>
                  Registered Users · {p.activeSubscriptions ?? 0} Active Paid
                </Text>
              </Card>

              <Card style={styles.kpiCard}>
                <BarChart2 size={16} color={colors.accent} />
                <Text style={[styles.kpiVal, { color: colors.text }]}>
                  {p.uniqueTestTakers ?? 0}
                </Text>
                <Text style={[styles.kpiLbl, { color: colors.muted }]}>
                  People Giving Tests ({p.testsInProgress ?? 0} in-progress now)
                </Text>
              </Card>

              <Card style={styles.kpiCard}>
                <TrendingUp size={16} color={colors.success} />
                <Text style={[styles.kpiVal, { color: colors.text }]}>
                  {p.totalTestAttempts ?? 0}
                </Text>
                <Text style={[styles.kpiLbl, { color: colors.muted }]}>
                  Completed Tests ({p.testsToday ?? 0} today · Avg {p.averageAccuracy ?? '—'}%)
                </Text>
              </Card>
            </View>

            {/* Active Subscriptions by Plan */}
            {Object.keys(p.subscriptionsByPlan || {}).length > 0 && (
              <Card style={{ gap: 10 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Active Paid Subscriptions by Plan ({p.activeSubscriptions ?? 0} total)
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {Object.entries(p.subscriptionsByPlan).map(([planId, count]: [string, any]) => (
                    <View
                      key={planId}
                      style={{
                        backgroundColor: colors.surface2,
                        borderWidth: 1,
                        borderColor: colors.line,
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                      }}
                    >
                      <Text style={{ fontSize: 12, color: colors.muted }}>{planId}</Text>
                      <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{count}</Text>
                    </View>
                  ))}
                </View>
              </Card>
            )}

            {/* Top Attempted Tests */}
            {(p.topTests || []).length > 0 && (
              <Card style={{ gap: 10 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Most Attempted Tests
                </Text>
                {p.topTests.map((t: any) => (
                  <View
                    key={t.testId}
                    style={[styles.funnelRow, { borderBottomColor: colors.line }]}
                  >
                    <Text style={{ fontSize: 13, color: colors.text, flex: 1, paddingRight: 10 }} numberOfLines={1}>
                      {t.title}
                    </Text>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.accent }}>
                      {t.attempts} attempts{t.avgAccuracy !== null ? ` · ${t.avgAccuracy}% avg` : ''}
                    </Text>
                  </View>
                ))}
              </Card>
            )}

            {/* Top KPI Grid */}
            <View style={styles.kpiGrid}>
              <Card style={styles.kpiCard}>
                <Users size={16} color={colors.accent} />
                <Text style={[styles.kpiVal, { color: colors.text }]}>
                  {m.uniqueVisitors ?? 0}
                </Text>
                <Text style={[styles.kpiLbl, { color: colors.muted }]}>
                  Unique Visitors ({m.totalPageViews ?? 0} views)
                </Text>
              </Card>

              <Card style={styles.kpiCard}>
                <BarChart2 size={16} color={colors.accent} />
                <Text style={[styles.kpiVal, { color: colors.text }]}>
                  {m.freeTestStarts ?? 0} / {m.freeTestCompletions ?? 0}
                </Text>
                <Text style={[styles.kpiLbl, { color: colors.muted }]}>
                  Free Test Starts / Completions
                </Text>
              </Card>

              <Card style={styles.kpiCard}>
                <TrendingUp size={16} color={colors.success} />
                <Text style={[styles.kpiVal, { color: colors.text }]}>
                  {m.signupCompleted ?? 0} / {m.paymentSuccess ?? 0}
                </Text>
                <Text style={[styles.kpiLbl, { color: colors.muted }]}>
                  Signups / Paid Passes
                </Text>
              </Card>

              <Card style={styles.kpiCard}>
                <IndianRupee size={16} color={colors.success} />
                <Text style={[styles.kpiVal, { color: colors.success }]}>
                  ₹{m.totalRevenue ?? 0}
                </Text>
                <Text style={[styles.kpiLbl, { color: colors.muted }]}>
                  Total Verified Revenue
                </Text>
              </Card>
            </View>

            {/* Funnel Conversion Rates */}
            <Card style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Funnel Conversion Rates
              </Text>
              {[
                { label: 'Landing → Free Test Start', val: fmtPct(c.landingToTestStartPct) },
                { label: 'Test Start → Completion', val: fmtPct(c.testStartToCompletionPct) },
                { label: 'Completion → Signup', val: fmtPct(c.completionToSignupPct) },
                { label: 'Signup → Paid Pass', val: fmtPct(c.signupToPaidPct) },
                { label: 'Overall Visitor → Paid', val: fmtPct(c.overallVisitorToPaidPct) },
                {
                  label: 'Revenue per Visitor',
                  val: typeof c.revenuePerVisitor === 'number' ? `₹${c.revenuePerVisitor}` : 'Unavailable',
                },
              ].map((row) => (
                <View
                  key={row.label}
                  style={[styles.funnelRow, { borderBottomColor: colors.line }]}
                >
                  <Text style={{ fontSize: 13.5, color: colors.text }}>{row.label}</Text>
                  <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.accent }}>
                    {row.val}
                  </Text>
                </View>
              ))}
            </Card>

            {/* Digital Books (2027 PDFs) */}
            <Card style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Digital Books (2027 PDFs)
                </Text>
                <Pill label={`₹${data?.digitalBooks?.totalRevenue ?? 0} total`} variant="accent" />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {[
                  { label: 'Paid Orders', val: String(data?.digitalBooks?.paidOrders ?? 0) },
                  { label: 'Revenue', val: `₹${data?.digitalBooks?.totalRevenue ?? 0}` },
                  { label: 'English PDF', val: String(data?.digitalBooks?.editions?.EN ?? 0) },
                  { label: 'Hindi PDF', val: String(data?.digitalBooks?.editions?.HI ?? 0) },
                  { label: 'Unpaid / Created', val: String(data?.digitalBooks?.pendingOrders ?? 0) },
                ].map((stat) => (
                  <View
                    key={stat.label}
                    style={{
                      flexGrow: 1,
                      minWidth: 120,
                      borderWidth: 1,
                      borderColor: colors.line,
                      backgroundColor: colors.surface2,
                      borderRadius: 10,
                      padding: 12,
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.muted }}>{stat.label}</Text>
                    <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 2 }}>{stat.val}</Text>
                  </View>
                ))}
              </View>
              {Array.isArray(data?.digitalBooks?.recentPaid) && data.digitalBooks.recentPaid.length > 0 ? (
                <View style={{ gap: 4, marginTop: 4 }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.muted, marginBottom: 4 }}>
                    Recent Paid Buyers ({data.digitalBooks.recentPaid.length})
                  </Text>
                  {data.digitalBooks.recentPaid.map((b: any) => (
                    <View key={b.id} style={[styles.funnelRow, { borderBottomColor: colors.line }]}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                          {b.buyerName} · ₹{b.amountInr} ({(b.skus || []).map((s: string) => s.replace('ASTRA-DIGITAL-', '')).join(', ')})
                        </Text>
                        <Text style={{ fontSize: 11.5, color: colors.muted }}>
                          {b.email}{b.phone ? ` · ${b.phone}` : ''}{b.paidAt ? ` · ${new Date(b.paidAt).toLocaleString('en-IN')}` : ''}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={{ fontSize: 13, color: colors.muted }}>
                  No paid digital book orders yet.
                </Text>
              )}
            </Card>

            {/* Exam-Wise Breakdown */}
            <Card style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Exam-Wise Funnel
              </Text>
              {Object.keys(data?.examBreakdown || {}).length === 0 ? (
                <Text style={{ fontSize: 13, color: colors.muted }}>
                  No exam-tagged events recorded in this window yet.
                </Text>
              ) : (
                Object.entries(data.examBreakdown).map(([exam, stats]: [string, any]) => (
                  <View key={exam} style={[styles.funnelRow, { borderBottomColor: colors.line }]}>
                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }}>
                      {exam.toUpperCase()}
                    </Text>
                    <Text style={{ fontSize: 12.5, color: colors.muted }}>
                      {stats.views} views · {stats.starts} starts · {stats.completions} done · {stats.paid} paid
                    </Text>
                  </View>
                ))
              )}
            </Card>

            {/* Traffic Source Attribution */}
            <Card style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Traffic Sources (UTM)
              </Text>
              {(!data?.sourceBreakdown || data.sourceBreakdown.length === 0) ? (
                <Text style={{ fontSize: 13, color: colors.muted }}>
                  No traffic attribution events recorded yet.
                </Text>
              ) : (
                data.sourceBreakdown.map((src: any) => (
                  <View key={src.source} style={[styles.funnelRow, { borderBottomColor: colors.line }]}>
                    <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.text }}>
                      {src.source}
                    </Text>
                    <Text style={{ fontSize: 12.5, color: colors.muted }}>
                      {src.uniqueVisitors} visitors · {src.starts} starts · {src.paid} paid (₹{src.revenue})
                    </Text>
                  </View>
                ))
              )}
            </Card>

            {/* Pending Direct UPI Claims */}
            <Card style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Direct UPI UTR Claims ({upiClaims.filter((c) => c.status === 'pending').length} pending)
              </Text>
              {upiClaims.length === 0 ? (
                <Text style={{ fontSize: 13, color: colors.muted }}>
                  No UPI UTR claims submitted yet.
                </Text>
              ) : (
                upiClaims.slice(0, 20).map((c: any) => (
                  <View key={c.claimId} style={[styles.funnelRow, { borderBottomColor: colors.line }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }}>
                        UTR: {c.utr} · ₹{c.expectedAmount} ({c.planName})
                      </Text>
                      <Text style={{ fontSize: 12, color: colors.muted }}>
                        {c.customerEmail || c.uid} · Status: {c.status.toUpperCase()}
                      </Text>
                    </View>
                    {c.status === 'pending' ? (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity
                          onPress={() => handleClaimAction(c.claimId, 'approve')}
                          disabled={actingClaimId === c.claimId}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            backgroundColor: colors.success,
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            borderRadius: 6,
                          }}
                        >
                          <Check size={13} color="#fff" />
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#fff' }}>
                            Approve
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleClaimAction(c.claimId, 'reject')}
                          disabled={actingClaimId === c.claimId}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            backgroundColor: colors.danger,
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            borderRadius: 6,
                          }}
                        >
                          <X size={13} color="#fff" />
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#fff' }}>
                            Reject
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                ))
              )}
            </Card>
          </>
        )}
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 18,
    gap: 16,
    paddingBottom: 48,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  headerBlock: {
    gap: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  centerBox: {
    padding: 40,
    alignItems: 'center',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    minWidth: 180,
    gap: 6,
  },
  kpiVal: {
    fontSize: 22,
    fontWeight: '700',
  },
  kpiLbl: {
    fontSize: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  funnelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
});
