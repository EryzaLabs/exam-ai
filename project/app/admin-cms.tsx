import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react-native';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Pill from '@/components/chalkboard/Pill';
import Button from '@/components/chalkboard/Button';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { API_BASE_URL } from '@/config/api';
import { auth } from '@/services/firebaseConfig';

type CmsTab = 'books' | 'homepage' | 'banners' | 'exams' | 'notes' | 'notifications' | 'config' | 'audit';

async function adminFetch(path: string, init: RequestInit = {}) {
  const token = await auth.currentUser?.getIdToken();
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(init.headers as Record<string, string> | undefined),
  };
  const resp = await fetch(`${API_BASE_URL}/admin/cms${path}`, { ...init, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.error || `Request failed (${resp.status})`);
  }
  return data;
}

export default function AdminCmsScreen() {
  const { colors, typography } = useChalkboardTheme();
  const [tab, setTab] = useState<CmsTab>('books');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<any>(null);

  // Edit existing book
  const [editingSku, setEditingSku] = useState<string | null>(null);
  const [editPriceRupees, setEditPriceRupees] = useState('');
  const [editMrpRupees, setEditMrpRupees] = useState('');
  const [editPdfFilename, setEditPdfFilename] = useState('');
  const [editPublished, setEditPublished] = useState(true);

  // Create new book
  const [showNewBook, setShowNewBook] = useState(false);
  const [newBookSku, setNewBookSku] = useState('');
  const [newBookSlug, setNewBookSlug] = useState('');
  const [newBookExamId, setNewBookExamId] = useState('uppsc');
  const [newBookTitleEn, setNewBookTitleEn] = useState('');
  const [newBookTitleHi, setNewBookTitleHi] = useState('');
  const [newBookPages, setNewBookPages] = useState('200');
  const [newBookPrice, setNewBookPrice] = useState('149');
  const [newBookMrp, setNewBookMrp] = useState('999');
  const [newBookPdfFilename, setNewBookPdfFilename] = useState('');
  const [newBookCoverUrl, setNewBookCoverUrl] = useState('');
  const [newBookSampleUrl, setNewBookSampleUrl] = useState('');

  // Homepage editable list
  const [draftSections, setDraftSections] = useState<any[]>([]);

  // Announcement banners
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');
  const [bannerRoute, setBannerRoute] = useState('/books');

  // Exam form
  const [newExamId, setNewExamId] = useState('');
  const [newExamNameEn, setNewExamNameEn] = useState('');
  const [newExamNameHi, setNewExamNameHi] = useState('');
  const [newExamShort, setNewExamShort] = useState('');

  // Daily Note form
  const [noteTitle, setNoteTitle] = useState('');
  const [noteChapter, setNoteChapter] = useState('');
  const [noteExamId, setNoteExamId] = useState('upsc');
  const [noteDay, setNoteDay] = useState('1');

  // Notifications CMS
  const [ntfCampaigns, setNtfCampaigns] = useState<any[]>([]);
  const [ntfDevices, setNtfDevices] = useState(0);
  const [ntfTitleEn, setNtfTitleEn] = useState('');
  const [ntfTitleHi, setNtfTitleHi] = useState('');
  const [ntfBodyEn, setNtfBodyEn] = useState('');
  const [ntfBodyHi, setNtfBodyHi] = useState('');
  const [ntfRoute, setNtfRoute] = useState('/books');
  const [ntfCategory, setNtfCategory] = useState('announcements');

  // Config state
  const [minBuild, setMinBuild] = useState('1');
  const [latestBuild, setLatestBuild] = useState('2');
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(false);
  const [maintenanceMsg, setMaintenanceMsg] = useState('');
  const [configVersion, setConfigVersion] = useState<number>(1);
  const [featureFlags, setFeatureFlags] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await adminFetch('/overview');
      setOverview(data);
      const policy = data.updatePolicy || {};
      setMinBuild(String(policy.minimumSupportedBuild || 1));
      setLatestBuild(String(policy.latestBuild || 2));
      setMaintenanceEnabled(Boolean(data.maintenance?.enabled));
      setMaintenanceMsg(String(data.maintenance?.messageEn || ''));
      setConfigVersion(Number(data.versions?.config || 1));
      setFeatureFlags(data.featureFlags || {});
      setDraftSections(Array.isArray(data.homepage?.sections) ? [...data.homepage.sections] : []);
      // Load notifications CMS list
      const token = await auth.currentUser?.getIdToken();
      if (token) {
        const nResp = await fetch(`${API_BASE_URL}/admin/notifications/campaigns`, {
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => null);
        if (nResp?.ok) {
          const nData = await nResp.json().catch(() => ({}));
          setNtfCampaigns(Array.isArray(nData.campaigns) ? nData.campaigns : []);
          setNtfDevices(Number(nData.registeredDevices || 0));
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load CMS overview (admin login required)');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleUploadAsset = async (
    kind: 'pdf' | 'cover' | 'sample',
    onSuccess: (res: any) => void
  ) => {
    try {
      setError(null);
      const picked = await DocumentPicker.getDocumentAsync({
        type: kind === 'cover' ? ['image/png', 'image/jpeg', 'image/webp'] : ['application/pdf'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      setSaving(true);
      const form = new FormData();
      form.append('kind', kind);
      if (asset.file) {
        form.append('file', asset.file);
      } else {
        form.append('file', {
          uri: asset.uri,
          name: asset.name,
          type: asset.mimeType || (kind === 'cover' ? 'image/webp' : 'application/pdf'),
        } as any);
      }
      const res = await adminFetch('/books/upload', { method: 'POST', body: form });
      onSuccess(res);
      setMessage(`Uploaded ${kind}: ${res.filename}`);
    } catch (err: any) {
      setError(err?.message || `Failed to upload ${kind}`);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBook = async () => {
    if (!newBookSku.trim() || !newBookSlug.trim() || !newBookTitleEn.trim()) {
      setError('SKU, slug, and English title are required.');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      setMessage(null);
      const pricePaise = Math.max(0, Math.round(Number(newBookPrice || 0) * 100));
      const mrpPaise = Math.max(0, Math.round(Number(newBookMrp || 0) * 100));
      await adminFetch('/books', {
        method: 'POST',
        body: JSON.stringify({
          sku: newBookSku.trim().toUpperCase(),
          slug: newBookSlug.trim().toLowerCase(),
          examId: newBookExamId.trim().toLowerCase() || 'upsc',
          language: newBookSlug.toLowerCase().includes('hindi') ? 'hi' : 'en',
          titleEn: newBookTitleEn.trim(),
          titleHi: newBookTitleHi.trim() || newBookTitleEn.trim(),
          editionLabelEn: newBookTitleEn.trim(),
          editionLabelHi: newBookTitleHi.trim() || newBookTitleEn.trim(),
          pageCount: Math.max(1, parseInt(newBookPages, 10) || 1),
          pricePaise,
          mrpPaise,
          isFree: pricePaise === 0,
          isPublished: true,
          isFeatured: true,
          isNew: true,
          pdfFilename: newBookPdfFilename.trim() || undefined,
          coverImagePath: newBookCoverUrl.trim() || undefined,
          samplePdfUrl: newBookSampleUrl.trim() || undefined,
        }),
      });
      setShowNewBook(false);
      setNewBookSku('');
      setNewBookSlug('');
      setNewBookTitleEn('');
      setNewBookTitleHi('');
      setNewBookPdfFilename('');
      setNewBookCoverUrl('');
      setNewBookSampleUrl('');
      setMessage('New digital book published — booksVersion bumped automatically.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to create book');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBook = async (book: any) => {
    try {
      setSaving(true);
      setError(null);
      setMessage(null);
      const pricePaise = Math.max(0, Math.round(Number(editPriceRupees || 0) * 100));
      const mrpPaise = Math.max(0, Math.round(Number(editMrpRupees || 0) * 100));
      await adminFetch(`/books/${encodeURIComponent(book.sku)}`, {
        method: 'PUT',
        body: JSON.stringify({
          pricePaise,
          mrpPaise,
          isPublished: editPublished,
          isFree: pricePaise === 0,
          ...(editPdfFilename.trim() ? { pdfFilename: editPdfFilename.trim() } : {}),
        }),
      });
      setMessage(`Updated ${book.sku} — booksVersion bumped automatically.`);
      setEditingSku(null);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to save book');
    } finally {
      setSaving(false);
    }
  };

  const moveSection = (index: number, delta: number) => {
    const next = [...draftSections];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setDraftSections(next.map((s, i) => ({ ...s, order: i + 1 })));
  };

  const handleSaveHomepage = async () => {
    try {
      setSaving(true);
      setError(null);
      setMessage(null);
      await adminFetch('/homepage', {
        method: 'PUT',
        body: JSON.stringify({
          expectedVersion: overview?.versions?.homepage,
          sections: draftSections,
        }),
      });
      setMessage('Homepage section order & visibility saved.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to save homepage');
    } finally {
      setSaving(false);
    }
  };

  const handleAddBanner = async () => {
    if (!bannerTitle.trim() || !bannerMsg.trim()) {
      setError('Banner title and message are required.');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      setMessage(null);
      const nextBanners = [
        ...(overview?.banners || []),
        {
          id: `banner-${Date.now()}`,
          titleEn: bannerTitle.trim(),
          titleHi: bannerTitle.trim(),
          messageEn: bannerMsg.trim(),
          messageHi: bannerMsg.trim(),
          severity: 'promo',
          ctaLabelEn: 'Open',
          ctaRoute: bannerRoute.trim() || '/books',
          enabled: true,
        },
      ];
      await adminFetch('/config', {
        method: 'PUT',
        body: JSON.stringify({
          expectedVersion: configVersion,
          banners: nextBanners,
        }),
      });
      setBannerTitle('');
      setBannerMsg('');
      setMessage('Announcement banner published.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to publish banner');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBanner = async (id: string) => {
    try {
      setSaving(true);
      setError(null);
      const nextBanners = (overview?.banners || []).filter((b: any) => b.id !== id);
      await adminFetch('/config', {
        method: 'PUT',
        body: JSON.stringify({
          expectedVersion: configVersion,
          banners: nextBanners,
        }),
      });
      setMessage('Announcement removed.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to remove banner');
    } finally {
      setSaving(false);
    }
  };

  const handleAddExam = async () => {
    if (!newExamId.trim() || !newExamNameEn.trim()) {
      setError('Exam ID and English name are required.');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      setMessage(null);
      await adminFetch('/exams', {
        method: 'POST',
        body: JSON.stringify({
          id: newExamId.trim().toLowerCase(),
          nameEn: newExamNameEn.trim(),
          nameHi: newExamNameHi.trim() || newExamNameEn.trim(),
          shortName: newExamShort.trim() || newExamNameEn.trim(),
          enabled: true,
          sortOrder: (overview?.exams?.length || 5) + 1,
        }),
      });
      setNewExamId('');
      setNewExamNameEn('');
      setNewExamNameHi('');
      setNewExamShort('');
      setMessage('Exam published — examsVersion bumped automatically.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to create exam');
    } finally {
      setSaving(false);
    }
  };

  const handleAddNote = async () => {
    if (!noteTitle.trim()) {
      setError('Note title is required.');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      setMessage(null);
      await adminFetch('/notes', {
        method: 'POST',
        body: JSON.stringify({
          id: `note-${Date.now()}`,
          day: Math.max(1, parseInt(noteDay, 10) || 1),
          title: noteTitle.trim(),
          chapter: noteChapter.trim() || noteTitle.trim(),
          description: '',
          examId: noteExamId.trim().toLowerCase() || 'upsc',
          isFreePreview: false,
          isPublished: true,
          pdfs: [],
        }),
      });
      setNoteTitle('');
      setNoteChapter('');
      setMessage('Daily note published — notesVersion bumped automatically.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to publish note');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveConfig = async () => {
    try {
      setSaving(true);
      setError(null);
      setMessage(null);
      await adminFetch('/config', {
        method: 'PUT',
        body: JSON.stringify({
          expectedVersion: configVersion,
          featureFlags,
          updatePolicy: {
            ...(overview?.updatePolicy || {}),
            minimumSupportedBuild: Math.max(1, parseInt(minBuild, 10) || 1),
            latestBuild: Math.max(1, parseInt(latestBuild, 10) || 1),
          },
          maintenance: {
            ...(overview?.maintenance || {}),
            enabled: maintenanceEnabled,
            messageEn: maintenanceMsg || 'Scheduled maintenance in progress.',
          },
        }),
      });
      setMessage('App configuration saved and synced.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCampaign = async () => {
    if (!ntfTitleEn.trim() || !ntfBodyEn.trim()) {
      setError('Notification English title and message are required.');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      setMessage(null);
      const token = await auth.currentUser?.getIdToken();
      const resp = await fetch(`${API_BASE_URL}/admin/notifications/campaigns`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          titleEn: ntfTitleEn.trim(),
          titleHi: ntfTitleHi.trim() || ntfTitleEn.trim(),
          bodyEn: ntfBodyEn.trim(),
          bodyHi: ntfBodyHi.trim() || ntfBodyEn.trim(),
          category: ntfCategory,
          route: ntfRoute.trim() || '/',
          dryRun: true, // Safe default — never spams prod users accidentally
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data?.error || 'Failed to save campaign');
      setNtfTitleEn('');
      setNtfTitleHi('');
      setNtfBodyEn('');
      setNtfBodyHi('');
      setMessage('Notification campaign saved in safe dry_run mode.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to create notification campaign');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelCampaign = async (id: string) => {
    try {
      setSaving(true);
      const token = await auth.currentUser?.getIdToken();
      await fetch(`${API_BASE_URL}/admin/notifications/campaigns/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      setMessage('Campaign cancelled.');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleRollback = async (resource: string, revision: number) => {
    try {
      setSaving(true);
      setError(null);
      setMessage(null);
      await adminFetch(`/rollback/${encodeURIComponent(resource)}/${revision}`, {
        method: 'POST',
      });
      setMessage(`Rolled back ${resource} to revision #${revision}.`);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Rollback failed');
    } finally {
      setSaving(false);
    }
  };

  const versions = overview?.versions || {};
  const books: any[] = overview?.books || [];
  const banners: any[] = overview?.banners || [];
  const exams: any[] = overview?.exams || [];
  const notes: any[] = overview?.notes || [];
  const auditLogs: any[] = overview?.auditLogs || [];
  const history: any[] = overview?.history || [];

  return (
    <AppShell maxWidth={1020}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={16} color={colors.muted} />
          <Text style={{ color: colors.muted, fontSize: 13.5, fontWeight: '600' }}>Back</Text>
        </TouchableOpacity>

        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={20} color={colors.accent} />
              <Text style={[styles.title, { color: colors.text, fontFamily: typography.headingFamily }]}>
                Astra Content Management (CMS)
              </Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 13, marginTop: 4 }}>
              Upload PDFs/covers/samples, manage digital books, reorder homepage, publish banners, add exams/notes, control flags, and roll back publications.
            </Text>
          </View>
          <Button
            title="Refresh"
            variant="secondary"
            size="sm"
            onPress={load}
            icon={<RefreshCw size={14} color={colors.text} />}
          />
        </View>

        <View style={styles.versionRow}>
          {Object.entries(versions).map(([k, v]) => (
            <Pill key={k} label={`${k}: v${v}`} variant="neutral" />
          ))}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 14 }}>
          {(['books', 'homepage', 'banners', 'exams', 'notes', 'notifications', 'config', 'audit'] as CmsTab[]).map((tKey) => (
            <TouchableOpacity
              key={tKey}
              onPress={() => setTab(tKey)}
              style={[
                styles.tabBtn,
                {
                  borderColor: tab === tKey ? colors.accent : colors.line,
                  backgroundColor: tab === tKey ? colors.accent : colors.surface2,
                },
              ]}
            >
              <Text style={{ color: tab === tKey ? colors.accentText : colors.text, fontWeight: '700', fontSize: 13 }}>
                {tKey.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {error ? (
          <Card style={{ borderColor: colors.danger, marginBottom: 12 }}>
            <Text style={{ color: colors.danger, fontSize: 13.5 }}>{error}</Text>
          </Card>
        ) : null}
        {message ? (
          <Card style={{ borderColor: colors.success, marginBottom: 12 }}>
            <Text style={{ color: colors.success, fontSize: 13.5 }}>{message}</Text>
          </Card>
        ) : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : null}

        {!loading && tab === 'books' && (
          <View style={{ gap: 12 }}>
            <Button
              title={showNewBook ? 'Hide New Book Form' : 'Add New Digital Book'}
              variant="primary"
              size="sm"
              onPress={() => setShowNewBook((v) => !v)}
              icon={<Plus size={14} color={colors.accentText} />}
              style={{ alignSelf: 'flex-start' }}
            />

            {showNewBook ? (
              <Card style={{ gap: 8 }}>
                <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>Create Digital Book</Text>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <TextInput value={newBookSku} onChangeText={setNewBookSku} placeholder="SKU (e.g. ASTRA-KVS-EN)" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, minWidth: 160, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                  <TextInput value={newBookSlug} onChangeText={setNewBookSlug} placeholder="Slug (e.g. kvs-english)" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, minWidth: 160, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                </View>
                <TextInput value={newBookTitleEn} onChangeText={setNewBookTitleEn} placeholder="Title (English)" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                <TextInput value={newBookTitleHi} onChangeText={setNewBookTitleHi} placeholder="Title (Hindi)" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput value={newBookExamId} onChangeText={setNewBookExamId} placeholder="Exam ID" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                  <TextInput value={newBookPages} onChangeText={setNewBookPages} keyboardType="numeric" placeholder="Pages" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                  <TextInput value={newBookPrice} onChangeText={setNewBookPrice} keyboardType="numeric" placeholder="Price ₹" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                  <TextInput value={newBookMrp} onChangeText={setNewBookMrp} keyboardType="numeric" placeholder="MRP ₹" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                </View>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Button title={newBookPdfFilename ? `PDF: ${newBookPdfFilename}` : 'Upload Full PDF'} size="sm" variant="secondary" icon={<Upload size={13} color={colors.text} />} onPress={() => handleUploadAsset('pdf', (r) => setNewBookPdfFilename(r.filename))} />
                  <Button title={newBookCoverUrl ? 'Cover Uploaded' : 'Upload Cover'} size="sm" variant="secondary" icon={<Upload size={13} color={colors.text} />} onPress={() => handleUploadAsset('cover', (r) => setNewBookCoverUrl(r.url || r.filename))} />
                  <Button title={newBookSampleUrl ? 'Sample Uploaded' : 'Upload Sample PDF'} size="sm" variant="secondary" icon={<Upload size={13} color={colors.text} />} onPress={() => handleUploadAsset('sample', (r) => setNewBookSampleUrl(r.url || r.filename))} />
                </View>
                <Button title="Publish Book" variant="primary" size="sm" disabled={saving} onPress={handleCreateBook} icon={<Save size={14} color={colors.accentText} />} />
              </Card>
            ) : null}

            {books.map((b) => {
              const isEditing = editingSku === b.sku;
              return (
                <Card key={b.sku} style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 200 }}>
                      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>{b.titleEn}</Text>
                      <Text style={{ color: colors.muted, fontSize: 12 }}>
                        {b.sku} · slug: {b.slug} · {b.pageCount} pp · exam: {b.examId}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      <Pill label={b.isPublished ? 'Published' : 'Hidden'} variant={b.isPublished ? 'owned' : 'danger'} />
                      <Pill label={`₹${Math.round((b.pricePaise || 0) / 100)}`} variant="accent" />
                    </View>
                  </View>

                  {isEditing ? (
                    <View style={{ gap: 8, marginTop: 6 }}>
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        <TextInput value={editPriceRupees} onChangeText={setEditPriceRupees} keyboardType="numeric" placeholder="Price (₹)" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                        <TextInput value={editMrpRupees} onChangeText={setEditMrpRupees} keyboardType="numeric" placeholder="MRP (₹)" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                      </View>
                      <Button
                        title={editPdfFilename ? `Replace PDF: ${editPdfFilename}` : 'Upload Replacement PDF'}
                        size="sm"
                        variant="secondary"
                        icon={<Upload size={13} color={colors.text} />}
                        onPress={() => handleUploadAsset('pdf', (r) => setEditPdfFilename(r.filename))}
                      />
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text style={{ color: colors.text, fontSize: 13 }}>Published</Text>
                        <Switch value={editPublished} onValueChange={setEditPublished} />
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Button title="Save" size="sm" variant="primary" disabled={saving} onPress={() => handleSaveBook(b)} icon={<Save size={14} color={colors.accentText} />} />
                        <Button title="Cancel" size="sm" variant="secondary" onPress={() => setEditingSku(null)} />
                      </View>
                    </View>
                  ) : (
                    <Button
                      title="Edit Price / PDF / Visibility"
                      size="sm"
                      variant="secondary"
                      onPress={() => {
                        setEditingSku(b.sku);
                        setEditPriceRupees(String(Math.round((b.pricePaise || 0) / 100)));
                        setEditMrpRupees(String(Math.round((b.mrpPaise || 0) / 100)));
                        setEditPdfFilename(b.pdfFilename || '');
                        setEditPublished(Boolean(b.isPublished));
                      }}
                      style={{ alignSelf: 'flex-start' }}
                    />
                  )}
                </Card>
              );
            })}
          </View>
        )}

        {!loading && tab === 'homepage' && (
          <View style={{ gap: 10 }}>
            <Button title="Save Section Order & Visibility" variant="primary" size="sm" disabled={saving} onPress={handleSaveHomepage} icon={<Save size={14} color={colors.accentText} />} style={{ alignSelf: 'flex-start' }} />
            {draftSections.map((s, idx) => (
              <Card key={s.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
                    #{idx + 1} · {s.titleEn || s.id}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    type: {s.type} · source: {s.source || 'default'}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TouchableOpacity onPress={() => moveSection(idx, -1)} disabled={idx === 0} style={styles.iconBtn}>
                    <ArrowUp size={16} color={idx === 0 ? colors.muted : colors.text} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => moveSection(idx, 1)} disabled={idx === draftSections.length - 1} style={styles.iconBtn}>
                    <ArrowDown size={16} color={idx === draftSections.length - 1 ? colors.muted : colors.text} />
                  </TouchableOpacity>
                  <Switch
                    value={Boolean(s.enabled)}
                    onValueChange={(val) => {
                      const next = [...draftSections];
                      next[idx] = { ...s, enabled: val };
                      setDraftSections(next);
                    }}
                  />
                </View>
              </Card>
            ))}
          </View>
        )}

        {!loading && tab === 'banners' && (
          <View style={{ gap: 12 }}>
            <Card style={{ gap: 8 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>Publish Announcement Banner</Text>
              <TextInput value={bannerTitle} onChangeText={setBannerTitle} placeholder="Title" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <TextInput value={bannerMsg} onChangeText={setBannerMsg} placeholder="Message" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <TextInput value={bannerRoute} onChangeText={setBannerRoute} placeholder="CTA Route (e.g. /books)" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <Button title="Publish Banner" variant="primary" size="sm" disabled={saving} onPress={handleAddBanner} />
            </Card>
            {banners.map((b) => (
              <Card key={b.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{b.titleEn}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>{b.messageEn}</Text>
                </View>
                <TouchableOpacity onPress={() => handleDeleteBanner(b.id)} style={styles.iconBtn}>
                  <Trash2 size={16} color={colors.danger} />
                </TouchableOpacity>
              </Card>
            ))}
          </View>
        )}

        {!loading && tab === 'exams' && (
          <View style={{ gap: 12 }}>
            <Card style={{ gap: 8 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>Add Exam</Text>
              <TextInput value={newExamId} onChangeText={setNewExamId} placeholder="Exam ID (e.g. kvs, ctet, nvs)" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <TextInput value={newExamNameEn} onChangeText={setNewExamNameEn} placeholder="English Name" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <TextInput value={newExamNameHi} onChangeText={setNewExamNameHi} placeholder="Hindi Name (optional)" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <TextInput value={newExamShort} onChangeText={setNewExamShort} placeholder="Short Name" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <Button title="Publish Exam" variant="primary" size="sm" disabled={saving} onPress={handleAddExam} />
            </Card>
            {exams.map((ex) => (
              <Card key={ex.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{ex.nameEn}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>id: {ex.id} · short: {ex.shortName}</Text>
                </View>
                <Pill label={ex.enabled ? 'Active' : 'Hidden'} variant={ex.enabled ? 'owned' : 'neutral'} />
              </Card>
            ))}
          </View>
        )}

        {!loading && tab === 'notes' && (
          <View style={{ gap: 12 }}>
            <Card style={{ gap: 8 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>Add Daily Note</Text>
              <TextInput value={noteTitle} onChangeText={setNoteTitle} placeholder="Note Title" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <TextInput value={noteChapter} onChangeText={setNoteChapter} placeholder="Chapter / Topic" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput value={noteExamId} onChangeText={setNoteExamId} placeholder="Exam ID" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                <TextInput value={noteDay} onChangeText={setNoteDay} keyboardType="numeric" placeholder="Day #" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              </View>
              <Button title="Publish Daily Note" variant="primary" size="sm" disabled={saving} onPress={handleAddNote} />
            </Card>
            {notes.map((n) => (
              <Card key={n.id}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>Day {n.day} · {n.title}</Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{n.chapter} · exam: {n.examId || 'upsc'}</Text>
              </Card>
            ))}
          </View>
        )}

        {!loading && tab === 'notifications' && (
          <View style={{ gap: 12 }}>
            <Card style={{ gap: 8 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>
                Compose Push Notification ({ntfDevices} devices registered)
              </Text>
              <TextInput value={ntfTitleEn} onChangeText={setNtfTitleEn} placeholder="Title (English)" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <TextInput value={ntfTitleHi} onChangeText={setNtfTitleHi} placeholder="Title (Hindi)" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <TextInput value={ntfBodyEn} onChangeText={setNtfBodyEn} placeholder="Message (English)" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <TextInput value={ntfBodyHi} onChangeText={setNtfBodyHi} placeholder="Message (Hindi)" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput value={ntfCategory} onChangeText={setNtfCategory} placeholder="Category (announcements/mock_tests)" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
                <TextInput value={ntfRoute} onChangeText={setNtfRoute} placeholder="Route (e.g. /books)" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
              </View>
              <Button title="Save Campaign (Dry Run)" variant="primary" size="sm" disabled={saving} onPress={handleCreateCampaign} />
            </Card>
            {ntfCampaigns.map((c) => (
              <Card key={c.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{c.titleEn}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    {c.category} · {c.route} · status: {c.status} · sent: {c.sentCount}
                  </Text>
                </View>
                {c.status !== 'cancelled' && c.status !== 'sent' ? (
                  <Button title="Cancel" size="sm" variant="secondary" disabled={saving} onPress={() => handleCancelCampaign(c.id)} />
                ) : null}
              </Card>
            ))}
          </View>
        )}

        {!loading && tab === 'config' && (
          <Card style={{ gap: 10 }}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>Play Store Update Policy & Maintenance Mode</Text>
            <Text style={{ color: colors.muted, fontSize: 12.5 }}>Minimum Supported Android Build (versionCode)</Text>
            <TextInput value={minBuild} onChangeText={setMinBuild} keyboardType="numeric" style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
            <Text style={{ color: colors.muted, fontSize: 12.5 }}>Latest Available Android Build (versionCode)</Text>
            <TextInput value={latestBuild} onChangeText={setLatestBuild} keyboardType="numeric" style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>Maintenance Mode</Text>
              <Switch value={maintenanceEnabled} onValueChange={setMaintenanceEnabled} />
            </View>
            <TextInput value={maintenanceMsg} onChangeText={setMaintenanceMsg} placeholder="Maintenance message" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface2 }]} />
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14, marginTop: 8 }}>Feature Flags</Text>
            {Object.entries(featureFlags).map(([flag, val]) => (
              <View key={flag} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: colors.text, fontSize: 13 }}>{flag}</Text>
                <Switch
                  value={Boolean(val)}
                  onValueChange={(next) => setFeatureFlags((prev) => ({ ...prev, [flag]: next }))}
                />
              </View>
            ))}
            <Button title="Save Configuration" variant="primary" disabled={saving} onPress={handleSaveConfig} icon={<Save size={15} color={colors.accentText} />} />
          </Card>
        )}

        {!loading && tab === 'audit' && (
          <View style={{ gap: 10 }}>
            <Card style={{ gap: 8 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>Rollback Snapshots</Text>
              {history.length === 0 ? (
                <Text style={{ color: colors.muted, fontSize: 13 }}>No snapshots yet.</Text>
              ) : (
                history.slice(0, 15).map((h, i) => (
                  <View key={`${h.resource}-${h.revision}-${i}`} style={styles.historyRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>
                        {h.resource} · rev #{h.revision}
                      </Text>
                      <Text style={{ color: colors.muted, fontSize: 11.5 }}>{h.createdAt}</Text>
                    </View>
                    <Button title="Rollback" size="sm" variant="secondary" disabled={saving} onPress={() => handleRollback(h.resource, h.revision)} icon={<RotateCcw size={13} color={colors.text} />} />
                  </View>
                ))
              )}
            </Card>
            <Card style={{ gap: 6 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>Recent Audit Log</Text>
              {auditLogs.length === 0 ? (
                <Text style={{ color: colors.muted, fontSize: 13 }}>No admin actions recorded yet.</Text>
              ) : (
                auditLogs.slice(0, 20).map((a, idx) => (
                  <Text key={idx} style={{ color: colors.muted, fontSize: 12 }}>
                    [{a.at || a.timestamp}] {a.actorEmail || a.actor || 'admin'}: {a.action} ({a.resource || a.target})
                  </Text>
                ))
              )}
            </Card>
          </View>
        )}
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  center: { padding: 40, alignItems: 'center' },
  container: { paddingBottom: 48 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 12, flexWrap: 'wrap' },
  title: { fontSize: 22, fontWeight: '800' },
  versionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 },
  tabBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  iconBtn: { padding: 6 },
});
