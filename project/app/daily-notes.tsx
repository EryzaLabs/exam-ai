import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Platform,
  Linking,
} from 'react-native';
import { router } from 'expo-router';
import {
  BookOpen,
  FileText,
  Play,
  Lock,
  CheckCircle2,
  Download,
  Eye,
  X,
  Sparkles,
  Crown,
} from 'lucide-react-native';
import { openInAppViewer } from '@/components/chalkboard/InAppViewerModal';
import { getCacheSync, readCache, setCache } from '@/lib/screen-cache';
import { useAuth } from '@/context/auth-context';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Button from '@/components/chalkboard/Button';
import Pill from '@/components/chalkboard/Pill';
import LegalFooter from '@/components/chalkboard/LegalFooter';
import WebPdfCanvasViewer from '@/components/WebPdfCanvasViewer';
import { auth } from '@/services/firebaseConfig';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://astra-backend.eryzalabs.cloud/api';

interface NotePdfItem {
  id: string;
  label: string;
  language: 'English' | 'Hindi';
  filename: string;
  pages: number;
  kind: 'notes' | 'mcqs';
}

interface DailyNoteEntry {
  id: string;
  day: number;
  title: string;
  chapter: string;
  description: string;
  isFreePreview: boolean;
  pdfs: NotePdfItem[];
  mockTest: {
    testId: string;
    filename: string;
    title: string;
    questionCount: number;
    durationMinutes: number;
  };
}

export default function DailyNotesScreen() {
  const { user } = useAuth();
  const { colors, radii } = useChalkboardTheme();
  const notesCacheKey = `daily-notes:${user?.uid || 'guest'}`;
  const cachedNotesInit = getCacheSync<{
    items: DailyNoteEntry[];
    hasNotesAccess: boolean;
    isExistingMockSubscriber: boolean;
  }>(notesCacheKey);
  const [loading, setLoading] = useState(!cachedNotesInit);
  const [items, setItems] = useState<DailyNoteEntry[]>(cachedNotesInit?.items || []);
  const [hasNotesAccess, setHasNotesAccess] = useState(Boolean(cachedNotesInit?.hasNotesAccess));
  const [isExistingMockSubscriber, setIsExistingMockSubscriber] = useState(
    Boolean(cachedNotesInit?.isExistingMockSubscriber)
  );
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerTitle, setViewerTitle] = useState('');
  const [viewerFilename, setViewerFilename] = useState('');
  const [viewerPdfBytes, setViewerPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const getAuthToken = useCallback(async () => {
    try {
      if (auth?.currentUser) {
        return await auth.currentUser.getIdToken();
      }
    } catch {}
    return null;
  }, []);

  const loadNotes = useCallback(async () => {
    const key = `daily-notes:${user?.uid || 'guest'}`;
    if (!getCacheSync(key)) {
      const disk = await readCache<{
        items: DailyNoteEntry[];
        hasNotesAccess: boolean;
        isExistingMockSubscriber: boolean;
      }>(key);
      if (disk) {
        setItems(disk.items || []);
        setHasNotesAccess(Boolean(disk.hasNotesAccess));
        setIsExistingMockSubscriber(Boolean(disk.isExistingMockSubscriber));
        setLoading(false);
      } else {
        setLoading(true);
      }
    }
    setErrorMsg('');
    try {
      const token = await getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${API_URL}/notes`, { headers });
      const data = await res.json();
      if (data?.success && Array.isArray(data.items)) {
        const nextHasNotes = Boolean(data.hasNotesAccess);
        const nextExisting = Boolean(data.isSubscribed && !data.hasNotesAccess);
        setItems(data.items);
        setHasNotesAccess(nextHasNotes);
        setIsExistingMockSubscriber(nextExisting);
        setCache(key, {
          items: data.items,
          hasNotesAccess: nextHasNotes,
          isExistingMockSubscriber: nextExisting,
        });
      } else if (!getCacheSync(key)) {
        setErrorMsg(data?.error || 'Could not load daily notes.');
      }
    } catch (e: any) {
      if (!getCacheSync(key)) {
        setErrorMsg(e?.message || 'Failed to connect to server.');
      }
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, user?.uid]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes, user?.uid]);

  const handleOpenPdf = async (entry: DailyNoteEntry, pdf: NotePdfItem, download = false) => {
    const unlocked = entry.isFreePreview || hasNotesAccess;
    if (!unlocked) {
      router.push({ pathname: '/premium', params: { plan: 'notes_monthly' } } as any);
      return;
    }

    const url = `${API_URL}/notes/pdf/${encodeURIComponent(pdf.filename)}${download ? '?download=1' : ''}`;
    if (Platform.OS !== 'web') {
      if (download) {
        Linking.openURL(url);
      } else {
        openInAppViewer({ url, title: pdf.label, type: 'pdf' });
      }
      return;
    }

    setPdfLoading(true);
    setViewerTitle(pdf.label);
    setViewerFilename(pdf.filename);
    if (!download) {
      setViewerVisible(true);
    }
    try {
      const token = await getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(url, { headers });
      if (res.status === 403) {
        setViewerVisible(false);
        router.push({ pathname: '/premium', params: { plan: 'notes_monthly' } } as any);
        return;
      }
      if (!res.ok) {
        throw new Error('Failed to load PDF');
      }
      if (download) {
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = pdf.filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
      } else {
        const buf = await res.arrayBuffer();
        setViewerPdfBytes(new Uint8Array(buf));
      }
    } catch (e: any) {
      setViewerVisible(false);
      setErrorMsg(e?.message || 'Unable to open PDF');
    } finally {
      setPdfLoading(false);
    }
  };

  const handleDownloadActivePdf = () => {
    if (Platform.OS !== 'web' || !viewerPdfBytes) return;
    const blob = new Blob([viewerPdfBytes.slice()], { type: 'application/pdf' });
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = viewerFilename || 'study-notes.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
  };

  const handleCloseViewer = () => {
    setViewerVisible(false);
    setViewerPdfBytes(null);
  };

  const handleStartMock = (entry: DailyNoteEntry) => {
    const unlocked = entry.isFreePreview || hasNotesAccess;
    if (!unlocked) {
      router.push({ pathname: '/premium', params: { plan: 'notes_monthly' } } as any);
      return;
    }
    router.push({
      pathname: '/mock-test',
      params: {
        filename: entry.mockTest.filename,
        title: entry.mockTest.title,
      },
    } as any);
  };

  return (
    <AppShell>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <BookOpen size={20} color={colors.accent} />
              <Text style={[styles.eyebrow, { color: colors.accent }]}>
                ASTRA EXAM MOCK TESTS • DAILY NOTES
              </Text>
            </View>
            <Text style={[styles.pageTitle, { color: colors.text }]}>
              Daily PDFs & Chapterwise Mock Tests
            </Text>
            <Text style={[styles.subtitle, { color: colors.muted }]}>
              Read high-yield daily study notes inside the app and immediately test yourself with chapterwise UPSC-pattern MCQs.
            </Text>
          </View>
        </View>

        {/* Subscription Access Banner */}
        <Card
          style={{
            ...styles.bannerCard,
            backgroundColor: hasNotesAccess ? '#ecfdf5' : colors.surface,
            borderColor: hasNotesAccess ? '#10b981' : colors.accent,
            borderWidth: 1.5,
          }}
        >
          {hasNotesAccess ? (
            <View style={styles.bannerInner}>
              <CheckCircle2 size={22} color="#059669" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.bannerTitle, { color: '#065f46' }]}>
                  Daily PDFs & Chapterwise Mocks Unlocked
                </Text>
                <Text style={[styles.bannerSub, { color: '#047857' }]}>
                  You have full access to read & download all daily study PDFs and attempt every chapterwise mock test.
                </Text>
              </View>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color={colors.accent} />
                <Text style={[styles.bannerTitle, { color: colors.text }]}>
                  {isExistingMockSubscriber
                    ? 'Your Existing Mock Pass is Active — Upgrade for Daily PDFs & Video Lectures!'
                    : 'Unlock All Daily PDFs & Chapterwise Mocks — Starting at ₹49/month'}
                </Text>
              </View>
              <Text style={[styles.bannerSub, { color: colors.muted }]}>
                {isExistingMockSubscriber
                  ? 'Your earlier mock test subscription remains 100% intact. Upgrade below to add Daily Study PDFs, Chapterwise Mocks, or Daily Video Lectures!'
                  : 'Day 1 RTE Act 2009 PDF is free to preview! Subscribe for ₹49/mo (Daily PDFs + Chapterwise Mocks), ₹99/mo (Both Notes + All Full Mocks), ₹199/mo (+ Daily Video Lectures), or ₹299 Lifetime (Complete App Forever).'}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <Button
                  title="₹49/mo • Notes & Chapterwise"
                  variant="secondary"
                  onPress={() => router.push({ pathname: '/premium', params: { plan: 'notes_monthly' } } as any)}
                />
                <Button
                  title="₹99/mo • Both Notes + All Mocks"
                  variant="primary"
                  onPress={() => router.push({ pathname: '/premium', params: { plan: 'combo_monthly' } } as any)}
                />
                <Button
                  title="₹299 • Lifetime Complete App"
                  variant="secondary"
                  onPress={() => router.push({ pathname: '/premium', params: { plan: 'lifetime' } } as any)}
                />
              </View>
            </View>
          )}
        </Card>

        {errorMsg ? (
          <Card style={{ padding: 16, borderColor: '#ef4444', borderWidth: 1 }}>
            <Text style={{ color: '#dc2626', fontWeight: '600' }}>{errorMsg}</Text>
          </Card>
        ) : null}

        {loading ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={{ marginTop: 10, color: colors.muted }}>Loading daily study notes...</Text>
          </View>
        ) : (
          <View style={{ gap: 16 }}>
            {items.map((entry) => {
              const unlocked = entry.isFreePreview || hasNotesAccess;
              return (
                <Card key={entry.id} style={{ ...styles.dayCard, borderColor: colors.line }}>
                  <View style={styles.dayHeader}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Pill label={`DAY ${entry.day}`} variant="accent" />
                      {entry.isFreePreview ? (
                        <Pill label="FREE PREVIEW" variant="success" />
                      ) : !unlocked ? (
                        <Pill label="₹49/mo PASS" variant="neutral" />
                      ) : (
                        <Pill label="UNLOCKED" variant="success" />
                      )}
                    </View>
                  </View>

                  <Text style={[styles.dayTitle, { color: colors.text }]}>{entry.title}</Text>
                  <Text style={[styles.dayDesc, { color: colors.muted }]}>{entry.description}</Text>

                  {/* PDFs List */}
                  <View style={{ gap: 8, marginTop: 12 }}>
                    {entry.pdfs.map((pdf) => (
                      <View
                        key={pdf.id}
                        style={[
                          styles.pdfRow,
                          { backgroundColor: colors.bg, borderColor: colors.line, borderRadius: radii.card },
                        ]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                          <FileText size={18} color={colors.accent} />
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.pdfLabel, { color: colors.text }]}>{pdf.label}</Text>
                            <Text style={[styles.pdfMeta, { color: colors.muted }]}>
                              {pdf.language} • {pdf.pages} Pages • Astra Exam Mock Tests
                            </Text>
                          </View>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <TouchableOpacity
                            style={[styles.iconBtn, { backgroundColor: colors.accent }]}
                            onPress={() => handleOpenPdf(entry, pdf, false)}
                          >
                            {unlocked ? <Eye size={14} color="#fff" /> : <Lock size={14} color="#fff" />}
                            <Text style={styles.iconBtnText}>
                              {unlocked ? 'Read PDF' : 'Unlock'}
                            </Text>
                          </TouchableOpacity>
                          {unlocked && Platform.OS === 'web' && (
                            <TouchableOpacity
                              style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1 }]}
                              onPress={() => handleOpenPdf(entry, pdf, true)}
                            >
                              <Download size={14} color={colors.text} />
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    ))}
                  </View>

                  {/* Linked Chapterwise Mock Test */}
                  <View
                    style={[
                      styles.mockBox,
                      { backgroundColor: colors.bg, borderColor: colors.line, borderRadius: radii.card },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.mockTitle, { color: colors.text }]}>{entry.mockTest.title}</Text>
                      <Text style={[styles.pdfMeta, { color: colors.muted }]}>
                        {entry.mockTest.questionCount} Questions • {entry.mockTest.durationMinutes} mins • Full Explanations
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[
                        styles.mockBtn,
                        { backgroundColor: unlocked ? '#10b981' : colors.accent },
                      ]}
                      onPress={() => handleStartMock(entry)}
                    >
                      {unlocked ? <Play size={14} color="#fff" /> : <Crown size={14} color="#fff" />}
                      <Text style={styles.iconBtnText}>
                        {unlocked ? 'Start Mock' : 'Unlock ₹49'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </Card>
              );
            })}
          </View>
        )}

        <LegalFooter />
      </ScrollView>

      {/* In-App PDF Viewer Modal (Web iframe) */}
      <Modal
        visible={viewerVisible}
        animationType="slide"
        onRequestClose={handleCloseViewer}
      >
        <View style={[styles.modalContainer, { backgroundColor: colors.bg }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.line, backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]} numberOfLines={1}>
              {viewerTitle}
            </Text>
            <TouchableOpacity onPress={handleCloseViewer} style={styles.closeBtn}>
              <X size={20} color={colors.text} />
            </TouchableOpacity>
          </View>
          {pdfLoading ? (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <ActivityIndicator size="large" color={colors.accent} />
              <Text style={{ marginTop: 10, color: colors.muted }}>Opening study PDF...</Text>
            </View>
          ) : viewerPdfBytes && Platform.OS === 'web' ? (
            <View style={{ flex: 1 }}>
              <WebPdfCanvasViewer
                data={viewerPdfBytes}
                filename={viewerFilename}
                onDownload={handleDownloadActivePdf}
              />
              {!hasNotesAccess && (
                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderTopWidth: 1,
                    borderTopColor: colors.line,
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                  }}
                >
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600', flex: 1 }}>
                    Unlock all Daily PDFs & Chapterwise Mocks for ₹49/mo — or get Both Mocks + PDFs for ₹99/mo!
                  </Text>
                  <TouchableOpacity
                    style={[styles.iconBtn, { backgroundColor: colors.accent }]}
                    onPress={() => {
                      handleCloseViewer();
                      router.push({ pathname: '/premium', params: { plan: 'combo_monthly' } } as any);
                    }}
                  >
                    <Sparkles size={14} color="#fff" />
                    <Text style={styles.iconBtnText}>See All Plans →</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ) : null}
        </View>
      </Modal>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingBottom: 48,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  pageTitle: {
    fontSize: 26,
    fontWeight: '800',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  bannerCard: {
    padding: 16,
  },
  bannerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bannerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  bannerSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  dayCard: {
    padding: 18,
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  dayTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  dayDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  pdfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderWidth: 1,
    gap: 10,
    flexWrap: 'wrap',
  },
  pdfLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  pdfMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  iconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  iconBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  mockBox: {
    marginTop: 12,
    padding: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  mockTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  mockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    height: 54,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    marginRight: 12,
  },
  closeBtn: {
    padding: 6,
  },
});
