import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import {
  ArrowLeft,
  Bell,
  HelpCircle,
  RefreshCw,
  Share2,
  Shield,
  Star,
  Trash2,
} from 'lucide-react-native';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Button from '@/components/chalkboard/Button';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { useLanguage } from '@/context/language-context';
import { useAuth } from '@/context/auth-context';
import { useAppConfig } from '@/context/app-config-context';
import {
  DEFAULT_NOTIFICATION_PREFS,
  getNotificationPrefs,
  NotificationPrefs,
  requestContextualPushPermission,
  saveNotificationPrefs,
} from '@/services/notification-service';
import { openPlayStoreListingForReview } from '@/services/play-review-service';
import { launchPlayStoreUpdate } from '@/services/play-updates-service';
import {
  ANDROID_DISTRIBUTION_MODE,
  NATIVE_OTA_CHANNEL,
  NATIVE_VERSION_CODE,
} from '@/config/checkout-policy';
import { API_BASE_URL, SITE_ORIGIN } from '@/config/api';
import { triggerDevTestCrash } from '@/services/error-reporting';

const ANALYTICS_CONSENT_KEY = '@astra_analytics_consent_v1';

export default function SettingsScreen() {
  const { colors, typography } = useChalkboardTheme();
  const { t, isHindi, toggleLang } = useLanguage();
  const { user } = useAuth();
  const { bootstrap, refreshAll } = useAppConfig();

  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(DEFAULT_NOTIFICATION_PREFS);
  const [analyticsConsent, setAnalyticsConsent] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    getNotificationPrefs().then(setNotifPrefs);
    AsyncStorage.getItem(ANALYTICS_CONSENT_KEY).then((val) => {
      if (val === 'false') setAnalyticsConsent(false);
    });
  }, []);

  const updateNotifPref = async (patch: Partial<NotificationPrefs>) => {
    const next = { ...notifPrefs, ...patch };
    setNotifPrefs(next);
    await saveNotificationPrefs(next);
    if (patch.enabled === true) {
      await requestContextualPushPermission();
    }
  };

  const toggleAnalytics = async (val: boolean) => {
    setAnalyticsConsent(val);
    await AsyncStorage.setItem(ANALYTICS_CONSENT_KEY, String(val));
  };

  const handleClearStudyCache = async () => {
    try {
      const keys = await AsyncStorage.getAllKeys();
      // Only remove cached content/sync keys — NEVER delete auth, purchases, or test history!
      const cacheKeys = keys.filter(
        (k) => k.startsWith('@astra_sync:') || k.startsWith('@astra_cache:')
      );
      if (cacheKeys.length > 0) {
        await AsyncStorage.multiRemove(cacheKeys);
      }
      await refreshAll(true);
      setStatusMsg(t('Cached study content cleared & refreshed. Purchases and history are safe.', 'कैश की गई सामग्री साफ़ कर दी गई। आपकी खरीद और इतिहास सुरक्षित हैं।'));
    } catch {
      setStatusMsg(t('Unable to clear cache right now.', 'अभी कैश साफ़ नहीं हो सका।'));
    }
  };

  const handleShare = async () => {
    await Share.share({
      message: `Prepare for Principal, VP, TGT & PGT exams with Astra Exam Prep: ${SITE_ORIGIN}`,
    }).catch(() => {});
  };

  const handleRequestAccountDeletion = () => {
    if (!user) {
      Alert.alert(t('Sign In Required', 'साइन इन आवश्यक'), t('Please sign in to manage or delete your account.', 'खाता हटाने के लिए साइन इन करें।'));
      return;
    }
    Alert.alert(
      t('Delete Account?', 'खाता हटाएँ?'),
      t(
        'This submits a deletion request for your Astra account, profile, and device tokens. Financial/payment records may be retained strictly as required by law.',
        'यह आपके खाते, प्रोफ़ाइल और डिवाइस टोकन को हटाने का अनुरोध भेजेगा।'
      ),
      [
        { text: t('Cancel', 'रद्द करें'), style: 'cancel' },
        {
          text: t('Request Deletion', 'हटाने का अनुरोध करें'),
          style: 'destructive',
          onPress: async () => {
            try {
              setDeleting(true);
              const token = await user.getIdToken();
              const resp = await fetch(`${API_BASE_URL}/account/delete-request`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ confirmed: true }),
              });
              const data = await resp.json().catch(() => ({}));
              if (!resp.ok) throw new Error(data?.error || 'Request failed');
              setStatusMsg(t('Account deletion request recorded. Reference: ', 'खाता हटाने का अनुरोध दर्ज हुआ: ') + (data.requestId || 'pending'));
            } catch (err: any) {
              setStatusMsg(err?.message || 'Unable to submit deletion request');
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  return (
    <AppShell maxWidth={780}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={16} color={colors.muted} />
          <Text style={{ color: colors.muted, fontSize: 13.5, fontWeight: '600' }}>{t('Back', 'वापस')}</Text>
        </TouchableOpacity>

        <Text style={[styles.title, { color: colors.text, fontFamily: typography.headingFamily }]}>
          {t('Settings & Privacy', 'सेटिंग्स और गोपनीयता')}
        </Text>

        {statusMsg ? (
          <Card style={{ borderColor: colors.accent, marginBottom: 14 }}>
            <Text style={{ color: colors.text, fontSize: 13 }}>{statusMsg}</Text>
          </Card>
        ) : null}

        <Card style={styles.section}>
          <View style={styles.sectionHead}>
            <Bell size={17} color={colors.accent} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Notifications', 'सूचनाएँ')}</Text>
          </View>
          <View style={styles.row}>
            <Text style={{ color: colors.text, flex: 1 }}>{t('Enable push notifications', 'पुश सूचनाएँ चालू करें')}</Text>
            <Switch value={notifPrefs.enabled} onValueChange={(v) => updateNotifPref({ enabled: v })} />
          </View>
          <View style={styles.row}>
            <Text style={{ color: colors.text, flex: 1 }}>{t('New mock tests', 'नए मॉक टेस्ट')}</Text>
            <Switch value={notifPrefs.mockTests} onValueChange={(v) => updateNotifPref({ mockTests: v })} />
          </View>
          <View style={styles.row}>
            <Text style={{ color: colors.text, flex: 1 }}>{t('Daily study reminders', 'दैनिक अध्ययन रिमाइंडर')}</Text>
            <Switch value={notifPrefs.studyReminders} onValueChange={(v) => updateNotifPref({ studyReminders: v })} />
          </View>
        </Card>

        <Card style={styles.section}>
          <View style={styles.sectionHead}>
            <Shield size={17} color={colors.accent} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Preferences & Privacy', 'प्राथमिकताएँ और गोपनीयता')}</Text>
          </View>
          <View style={styles.row}>
            <Text style={{ color: colors.text, flex: 1 }}>{t('Language', 'भाषा')}: {isHindi ? 'हिंदी' : 'English'}</Text>
            <Button title={isHindi ? 'Switch to EN' : 'हिंदी'} size="sm" variant="secondary" onPress={toggleLang} />
          </View>
          <View style={styles.row}>
            <Text style={{ color: colors.text, flex: 1 }}>{t('Usage analytics & crash diagnostics', 'उपयोग एनालिटिक्स')}</Text>
            <Switch value={analyticsConsent} onValueChange={toggleAnalytics} />
          </View>
          <Button
            title={t('Clear Cached Study Content', 'कैश की गई अध्ययन सामग्री साफ़ करें')}
            size="sm"
            variant="secondary"
            onPress={handleClearStudyCache}
            icon={<RefreshCw size={14} color={colors.text} />}
          />
        </Card>

        <Card style={styles.section}>
          <View style={styles.sectionHead}>
            <HelpCircle size={17} color={colors.accent} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Support & Updates', 'सहायता और अपडेट')}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button title={t('Check for Updates', 'अपडेट जाँचें')} size="sm" variant="secondary" onPress={() => launchPlayStoreUpdate()} />
            <Button title={t('Rate Astra', 'रेट करें')} size="sm" variant="secondary" icon={<Star size={14} color={colors.text} />} onPress={openPlayStoreListingForReview} />
            <Button title={t('Share Astra', 'शेयर करें')} size="sm" variant="secondary" icon={<Share2 size={14} color={colors.text} />} onPress={handleShare} />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 6 }}>
            <TouchableOpacity onPress={() => Linking.openURL(`${SITE_ORIGIN}/privacy`)}>
              <Text style={{ color: colors.accent, fontSize: 13 }}>{t('Privacy Policy', 'गोपनीयता नीति')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => Linking.openURL(`${SITE_ORIGIN}/terms`)}>
              <Text style={{ color: colors.accent, fontSize: 13 }}>{t('Terms', 'नियम')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => Linking.openURL(`${SITE_ORIGIN}/refund`)}>
              <Text style={{ color: colors.accent, fontSize: 13 }}>{t('Refund Policy', 'रिफंड नीति')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => Linking.openURL(`${SITE_ORIGIN}/delete-account`)}>
              <Text style={{ color: colors.accent, fontSize: 13 }}>{t('Web Account Deletion', 'खाता हटाने का वेब पेज')}</Text>
            </TouchableOpacity>
          </View>
        </Card>

        {user ? (
          <Card style={{ ...styles.section, borderColor: colors.danger }}>
            <Text style={[styles.sectionTitle, { color: colors.danger }]}>{t('Account Deletion', 'खाता हटाना')}</Text>
            <Button
              title={deleting ? t('Submitting...', 'भेजा जा रहा है...') : t('Request Account Deletion', 'खाता हटाने का अनुरोध करें')}
              size="sm"
              variant="secondary"
              disabled={deleting}
              icon={<Trash2 size={14} color={colors.danger} />}
              onPress={handleRequestAccountDeletion}
            />
          </Card>
        ) : null}

        <Card style={styles.section}>
          <Text style={{ color: colors.muted, fontSize: 12.5 }}>
            Astra Exam Prep v{Constants.expoConfig?.version || '1.0.1'} (build {NATIVE_VERSION_CODE || 2})
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            Platform: {Platform.OS} · Mode: {ANDROID_DISTRIBUTION_MODE} · Channel: {NATIVE_OTA_CHANNEL}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            Last Content Sync: {bootstrap?.updatedAt || 'offline / cached'}
          </Text>
          {__DEV__ ? (
            <Button
              title="[DEV] Test Crash Reporting"
              size="sm"
              variant="secondary"
              onPress={triggerDevTestCrash}
              style={{ marginTop: 8, alignSelf: 'flex-start' }}
            />
          ) : null}
        </Card>
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  container: { paddingBottom: 48, gap: 14 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  title: { fontSize: 24, fontWeight: '800', marginBottom: 4 },
  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 15.5, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
});
