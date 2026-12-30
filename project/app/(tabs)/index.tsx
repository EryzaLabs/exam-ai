import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
  useWindowDimensions,
  Image,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Play,
  RotateCcw,
  Zap,
  ArrowRight,
  Target,
  CheckCircle2,
  Clock,
  Calendar,
  Award,
  Sparkles,
  ChevronRight,
  BookOpen,
} from 'lucide-react-native';
import { useAuth } from '@/context/auth-context';
import { getCacheSync, isCacheFresh, readCache, setCache } from '@/lib/screen-cache';
import AstraSplash from '@/components/chalkboard/AstraSplash';
import { useSub } from '@/context/subscription-context';
import { useExam, EXAMS } from '@/context/exam-context';
import { useLanguage } from '@/context/language-context';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { SSCCGLService } from '@/services/ssc-cgl-service';
import { TestProgressService, SavedTestState, TestResult } from '@/services/test-progress-service';
import UserService from '@/services/user-service';
import PaperService, { INITIAL_TGT_PGT_PAPERS } from '@/services/paper-service';
import ExamPicker, { FIRST_VISIT_EXAM_STORAGE_KEY } from '@/components/first-visit/ExamPicker';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Button from '@/components/chalkboard/Button';
import Pill from '@/components/chalkboard/Pill';
import ProgressRing from '@/components/chalkboard/ProgressRing';
import ProgressBar from '@/components/chalkboard/ProgressBar';
import TopicBar from '@/components/chalkboard/TopicBar';
import SeriesCard from '@/components/chalkboard/SeriesCard';
import OfferCard from '@/components/chalkboard/OfferCard';
import LegalFooter from '@/components/chalkboard/LegalFooter';
import { maybePromptCommunity } from '@/components/chalkboard/CommunityPromptModal';
import SpotlightTarget from '@/components/SpotlightTarget';
import {
  useWalkthrough,
  hasCompletedWalkthrough,
} from '@/context/walkthrough-context';
import { extractTestTopicAndSubject } from '@/utils/topic-resolver';
import { useAppConfig } from '@/context/app-config-context';
import { canInitiateCheckout } from '@/config/checkout-policy';
import { DigitalBookEdition, fetchDigitalCatalog } from '@/services/book-service';
import {
  DynamicBookCarousel,
  RemoteAnnouncementStrip,
  RemotePromoCard,
} from '@/components/home/SectionRegistry';

const WEEK_DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function HomeScreen() {
  const { user, isLoading: authLoading } = useAuth();
  const { isSubscribed, isHighestTier } = useSub();
  const { examMode, examInfo } = useExam();
  const { bootstrap, banners, homepageSections, isFeatureEnabled } = useAppConfig();
  const showUpgradeOffers =
    !isHighestTier && canInitiateCheckout(isFeatureEnabled('androidInAppCheckoutEnabled', true));
  const { startWalkthrough } = useWalkthrough();
  const { t, isHindi } = useLanguage();
  const { colors, typography, radii } = useChalkboardTheme();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;

  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);
  const [showFirstVisitPicker, setShowFirstVisitPicker] = useState<boolean | null>(null);
  const [activeTests, setActiveTests] = useState<SavedTestState[]>([]);
  const [testHistory, setTestHistory] = useState<TestResult[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [catalogPapers, setCatalogPapers] = useState<any[]>([]);
  const [digitalBooks, setDigitalBooks] = useState<DigitalBookEdition[]>([]);
  const [showAllImportant, setShowAllImportant] = useState(false);

  // Sync dynamic digital books whenever backend booksVersion changes
  useEffect(() => {
    let alive = true;
    fetchDigitalCatalog(false)
      .then((res) => {
        if (alive && Array.isArray(res?.editions)) {
          setDigitalBooks(res.editions);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [bootstrap?.booksVersion]);

  const importantQuizzes = useMemo(() => {
    const list = (catalogPapers || []).filter((p: any) => {
      const fn = String(p?.filename || '');
      return (
        fn.startsWith('custom_mocks/') &&
        (p.isImportant ||
          fn.includes('imp_') ||
          fn.includes('hourly_') ||
          fn.includes('upsc_') ||
          fn.includes('upessc_'))
      );
    });
    const rank = (fn: string) => {
      if (fn.startsWith('custom_mocks/imp_')) return 0;
      if (fn.startsWith('custom_mocks/upsc_') || fn.startsWith('custom_mocks/upessc_')) return 1;
      return 2;
    };
    return [...list].sort((a: any, b: any) => {
      const ra = rank(String(a.filename || ''));
      const rb = rank(String(b.filename || ''));
      if (ra !== rb) return ra - rb;
      return String(b.filename || '').localeCompare(String(a.filename || ''));
    });
  }, [catalogPapers]);

  const loadData = useCallback(async () => {
    if (authLoading) {
      return;
    }

    try {
      const cacheKey = user ? `home:${user.uid}` : null;

      // 1. Guest Check
      if (!user) {
        if (!hasLoadedRef.current) setLoading(true);
        let savedExam: string | null = null;
        try {
          savedExam = await AsyncStorage.getItem(FIRST_VISIT_EXAM_STORAGE_KEY);
        } catch {}

        if (
          savedExam &&
          (savedExam === 'upsc' || savedExam === 'uppsc' || savedExam === 'tgt' || savedExam === 'pgt')
        ) {
          router.replace(`/exam/${savedExam}` as any);
          return;
        }

        setShowFirstVisitPicker(true);
        setLoading(false);
        return;
      }

      // 1b. Instant cache hydration (memory first, then AsyncStorage)
      if (cacheKey && !hasLoadedRef.current) {
        const cached = getCacheSync<any>(cacheKey) || (await readCache<any>(cacheKey));
        if (cached) {
          setProfile(cached.profile ?? null);
          setTestHistory(cached.testHistory ?? []);
          setActiveTests(cached.activeTests ?? []);
          if (Array.isArray(cached.catalogPapers)) setCatalogPapers(cached.catalogPapers);
          setShowFirstVisitPicker(false);
          hasLoadedRef.current = true;
          setLoading(false);
        } else {
          setLoading(true);
        }
      }

      // 2. Logged-in user data (background refresh)
      const [userProfile, history, saved, papersList] = await Promise.all([
        UserService.getUserProfile(user.uid),
        TestProgressService.getTestHistory(),
        TestProgressService.getSavedTests(),
        SSCCGLService.fetchPapersList().catch(() => []),
      ]);

      const safeHistory = history || [];
      const submittedAttemptIds = new Set(safeHistory.map((h) => h.attemptId).filter(Boolean));
      const cleanSaved = (saved || []).filter((s) => {
        const alreadyByAttempt = s.attemptId && submittedAttemptIds.has(s.attemptId);
        const alreadyByNewerFinish = safeHistory.some(
          (h) =>
            (h.testId === s.testId || (s.filename && (h as any).filename === s.filename)) &&
            new Date(h.date).getTime() >= (s.lastUpdated || 0)
        );
        if (alreadyByAttempt || alreadyByNewerFinish) {
          TestProgressService.clearTestProgress(s.testId).catch(() => {});
          return false;
        }
        return true;
      });

      setProfile(userProfile);
      setTestHistory(safeHistory);
      setActiveTests(cleanSaved);
      if (Array.isArray(papersList)) setCatalogPapers(papersList);
      setShowFirstVisitPicker(false);
      if (cacheKey) {
        setCache(cacheKey, {
          profile: userProfile,
          testHistory: safeHistory,
          activeTests: cleanSaved,
          catalogPapers: Array.isArray(papersList) ? papersList : [],
        });
      }

      const done = await hasCompletedWalkthrough();
      if (!done) {
        startWalkthrough('home');
      } else {
        maybePromptCommunity().catch(() => {});
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      hasLoadedRef.current = true;
      setLoading(false);
    }
  }, [user, authLoading]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      if (user && isCacheFresh(`home:${user.uid}`, 60_000)) return;
      loadData();
    }, [loadData, user])
  );

  // Performance calculations
  const totalAttemptedQuestions = useMemo(() => {
    return testHistory.reduce((sum, t) => {
      const qCount =
        t.totalQuestions ||
        t.sectionAnalytics?.reduce((s: number, a: any) => s + (a.attempted || 0), 0) ||
        (t.answers ? t.answers.length : 0);
      return sum + qCount;
    }, 0);
  }, [testHistory]);

  const totalCorrectQuestions = useMemo(() => {
    return testHistory.reduce((sum, t) => {
      const cCount =
        t.totalCorrect ??
        (t.sectionAnalytics?.reduce((s: number, a: any) => s + (a.correct || 0), 0) ||
          (t.answers ? t.answers.filter((a: any) => a.isCorrect).length : 0));
      return sum + cCount;
    }, 0);
  }, [testHistory]);

  const overallAccuracy =
    totalAttemptedQuestions > 0
      ? Math.round((totalCorrectQuestions / totalAttemptedQuestions) * 100)
      : 0;

  const totalMinutesSpent = useMemo(() => {
    return Math.round(
      testHistory.reduce((sum, t) => sum + (t.timeTaken || 0), 0) / 60
    );
  }, [testHistory]);

  // Topic mastery map
  const topicBreakdown = useMemo(() => {
    const map: Record<string, { topic: string; total: number; correct: number }> = {};

    testHistory.forEach((t) => {
      const resolved = extractTestTopicAndSubject(t);
      if (t.sectionAnalytics && t.sectionAnalytics.length > 0) {
        t.sectionAnalytics.forEach((sec: any) => {
          let name = sec.sectionTitle || sec.sectionName || sec.title;
          if (!name || name === 'main' || name === 'Full Mock CBT') {
            name = resolved.topic;
          }
          if (name && name !== 'Full Mock CBT Exam') {
            if (!map[name]) map[name] = { topic: name, total: 0, correct: 0 };
            map[name].total += sec.attempted || 0;
            map[name].correct += sec.correct || 0;
          }
        });
      } else {
        const name = resolved.topic;
        if (name && name !== 'Full Mock CBT Exam') {
          if (!map[name]) map[name] = { topic: name, total: 0, correct: 0 };
          const attempted = t.answers ? t.answers.length : (t.totalQuestions || 20);
          const correct = t.totalCorrect ?? Math.round((attempted * (t.accuracy || 0)) / 100);
          map[name].total += attempted;
          map[name].correct += correct;
        }
      }
    });

    return Object.values(map)
      .map((item) => ({
        ...item,
        accuracy: item.total > 0 ? (item.correct / item.total) * 100 : 0,
      }))
      .sort((a, b) => a.accuracy - b.accuracy); // weakest first
  }, [testHistory]);

  // Real Study Streak & Current Week (Mon..Sun) calculation
  const streakInfo = useMemo(() => {
    const toLocalDateKey = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    const practicedKeys = new Set<string>();
    testHistory.forEach((item: any) => {
      const rawDate = item.date || item.completedAt || item.timestamp;
      if (!rawDate) return;
      const d = new Date(rawDate);
      if (!isNaN(d.getTime())) {
        practicedKeys.add(toLocalDateKey(d));
      }
    });
    activeTests.forEach((item: any) => {
      if (!item.lastUpdated) return;
      const d = new Date(item.lastUpdated);
      if (!isNaN(d.getTime())) {
        practicedKeys.add(toLocalDateKey(d));
      }
    });

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayKey = toLocalDateKey(todayStart);

    // Consecutive days streak ending today (or yesterday if not yet practiced today)
    let currentStreak = 0;
    const cursor = new Date(todayStart);
    if (!practicedKeys.has(todayKey)) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (practicedKeys.has(toLocalDateKey(cursor))) {
      currentStreak++;
      cursor.setDate(cursor.getDate() - 1);
    }

    // Current week Monday..Sunday (0 = Mon .. 6 = Sun)
    const jsDay = todayStart.getDay(); // 0=Sun, 1=Mon..6=Sat
    const todayWeekIdx = jsDay === 0 ? 6 : jsDay - 1;
    const monday = new Date(todayStart);
    monday.setDate(todayStart.getDate() - todayWeekIdx);

    const weeklyStreakDays = WEEK_DAYS.map((_, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      return practicedKeys.has(toLocalDateKey(d));
    });

    return { currentStreak, weeklyStreakDays, todayWeekIdx };
  }, [testHistory, activeTests]);

  const weakTopics = useMemo(() => {
    return topicBreakdown.filter((t) => t.accuracy < 50);
  }, [topicBreakdown]);

  const suggestedPapers = useMemo(() => {
    const filtered = catalogPapers.filter((p: any) => {
      if (examMode === 'pgt') return p.series === 'pgt' || p.filename?.includes('pgt');
      if (examMode === 'tgt') return p.series === 'tgt' || p.filename?.includes('tgt');
      return p.filename?.includes('full_mocks/') || p.series === 'upsc';
    });
    const base = filtered.length > 0 ? filtered : catalogPapers;
    const attemptedKeys = new Set(
      testHistory.flatMap((h: any) => [h.testId, h.filename].filter(Boolean))
    );
    const unattempted = base.filter(
      (p: any) => !attemptedKeys.has(p.testId) && !attemptedKeys.has(p.id) && !attemptedKeys.has(p.filename)
    );
    const pool = unattempted.length > 0 ? unattempted : base;
    return pool.slice(0, isSubscribed ? 4 : 2);
  }, [catalogPapers, examMode, testHistory, isSubscribed]);

  if (authLoading || loading) {
    return (
      <AstraSplash
        subtitle={t('UPSC  ·  UPESSC  ·  DSSSB  Exam Prep', 'UPSC  ·  UPESSC  ·  DSSSB  परीक्षा तैयारी')}
      />
    );
  }

  // 1. GUEST STATE
  if (showFirstVisitPicker) {
    return <ExamPicker />;
  }

  const hasPastAttempts = testHistory.length > 0;
  const hasActiveResume = activeTests.length > 0;
  const currentExamInfo = EXAMS[examMode] || EXAMS.upsc;
  const activeSeriesPrice =
    examMode === 'pgt' || examMode === 'tgt' ? 199 : isSubscribed ? 299 : 49;
  const activeSeriesOriginal =
    examMode === 'pgt' || examMode === 'tgt' ? 999 : isSubscribed ? 999 : 299;

  const renderBookPreorderBanner = () => {
    const promoSections = (homepageSections || []).filter(
      (s) => s.enabled && s.type === 'promo_card'
    );
    const bookSection = (homepageSections || []).find(
      (s) => s.enabled && s.type === 'book_carousel'
    );
    const filteredBooks =
      bookSection?.source === 'featured_books'
        ? digitalBooks.filter((b) => b.isFeatured !== false)
        : digitalBooks;
    const displayBooks = (filteredBooks.length > 0 ? filteredBooks : digitalBooks).slice(
      0,
      bookSection?.limit || 12
    );

    return (
      <View>
        <RemoteAnnouncementStrip banners={banners} />
        {displayBooks.length > 0 ? (
          <DynamicBookCarousel
            books={displayBooks}
            title={
              bookSection
                ? isHindi
                  ? bookSection.titleHi || bookSection.titleEn
                  : bookSection.titleEn
                : undefined
            }
            subtitle={
              bookSection
                ? isHindi
                  ? bookSection.subtitleHi || bookSection.subtitleEn
                  : bookSection.subtitleEn
                : undefined
            }
          />
        ) : null}
        {promoSections.map((sec) => (
          <RemotePromoCard key={sec.id} section={sec} />
        ))}
      </View>
    );
  };

  const renderImportantQuizzes = () => {
    if (importantQuizzes.length === 0) return null;
    const visible = showAllImportant ? importantQuizzes : importantQuizzes.slice(0, 6);
    return (
      <View style={{ marginTop: 18, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>
              {t('Important Quizzes (Free)', 'महत्वपूर्ण क्विज़ (निःशुल्क)')}
            </Text>
            <Pill label={`${importantQuizzes.length}`} variant="accent" />
          </View>
          {importantQuizzes.length > 6 ? (
            <TouchableOpacity onPress={() => setShowAllImportant((v) => !v)}>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.accent }}>
                {showAllImportant
                  ? t('Show less', 'कम दिखाएँ')
                  : t(`View all (${importantQuizzes.length})`, `सभी देखें (${importantQuizzes.length})`)}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <View style={{ gap: 8 }}>
          {visible.map((q: any, idx: number) => (
            <Card key={q.filename || q.id || idx} style={{ padding: 13 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }} numberOfLines={2}>
                    {q.title || q.testName || q.filename}
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>
                    {(q.totalQuestions || 12)} {t('questions', 'प्रश्न')} • {t('Free', 'निःशुल्क')}
                  </Text>
                </View>
                <Button
                  title={t('Start Quiz', 'शुरू करें')}
                  variant="primary"
                  size="sm"
                  onPress={() =>
                    router.push({
                      pathname: '/mock-test',
                      params: { filename: q.filename },
                    } as any)
                  }
                />
              </View>
            </Card>
          ))}
        </View>
      </View>
    );
  };

  const renderSuggestedPapers = (heading: string) => {
    if (suggestedPapers.length === 0) return null;
    return (
      <View style={{ marginTop: 14, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }}>
            {heading}
          </Text>
          <TouchableOpacity onPress={() => router.push('/test-list')}>
            <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.accent }}>
              {t('Browse all', 'सभी देखें')}
            </Text>
          </TouchableOpacity>
        </View>
        {suggestedPapers.map((paper: any, idx: number) => (
          <Card key={paper.filename || paper.id || idx} style={{ padding: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Pill
                    label={isSubscribed ? `SUGGESTED #${idx + 1}` : `FREE MOCK #${idx + 1}`}
                    variant={isSubscribed ? 'accent' : 'success'}
                  />
                  <Text style={{ fontSize: 12, color: colors.muted }}>
                    {paper.totalQuestions || 120} Qs · Full CBT
                  </Text>
                </View>
                <Text
                  style={{ fontSize: 14.5, fontWeight: '700', color: colors.text }}
                  numberOfLines={1}
                >
                  {paper.title}
                </Text>
              </View>
              <Button
                title={t('Start', 'शुरू करें')}
                variant="primary"
                size="sm"
                onPress={() =>
                  router.push({
                    pathname: '/test-instructions',
                    params: {
                      testId: paper.testId || paper.id,
                      filename: paper.filename,
                    },
                  } as any)
                }
                icon={<Play size={12} color={colors.accentText} />}
              />
            </View>
          </Card>
        ))}
      </View>
    );
  };

  return (
    <AppShell maxWidth={1080}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.contentLayoutRow}>
          {/* Main Feed Column */}
          <View style={styles.mainFeedColumn}>
            {/* 2. FREE USER WITH NO ATTEMPTS */}
            {!hasPastAttempts && !hasActiveResume ? (
              <View style={styles.zeroStateContainer}>
                {/* Warm-Up Hero Banner */}
                <Card isHero style={styles.warmUpCard}>
                  <View style={styles.warmUpBadge}>
                    <Zap size={14} color={colors.accent} />
                    <Text style={[styles.warmUpBadgeText, { color: colors.text }]}>
                      {t('READY TO BEGIN?', 'शुरू करने के लिए तैयार?')}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.warmUpTitle,
                      {
                        color: colors.text,
                        fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
                      },
                    ]}
                  >
                    {t('Start a 10-Question Diagnostic Warm-Up', '10-प्रश्नों का डायग्नोस्टिक वार्म-अप शुरू करें')}
                  </Text>
                  <Text style={[styles.warmUpSub, { color: colors.muted }]}>
                    {t(
                      `Take a quick 10-minute baseline test in ${currentExamInfo.shortName} to identify your starting strengths and topic weaknesses.`,
                      `अपनी शुरुआती ताकत और कमजोर विषयों को पहचानने के लिए ${currentExamInfo.shortName} में 10 मिनट का क्विक टेस्ट दें।`
                    )}
                  </Text>

                  <View style={styles.warmUpActionRow}>
                    <Button
                      title={t('Start 10-question warm-up', '10-प्रश्नों का वार्म-अप शुरू करें')}
                      variant="primary"
                      size="md"
                      onPress={() => router.push('/practice')}
                      iconRight={<ArrowRight size={15} color={colors.accentText} />}
                    />
                  </View>
                </Card>

                {/* Daily Goal Box (Clean progress ring without empty zero clutter) */}
                <Card style={styles.goalCard}>
                  <View style={styles.goalRow}>
                    <ProgressRing
                      percentage={0}
                      size={90}
                      strokeWidth={7}
                      label="0/20"
                      sublabel={t('Questions', 'प्रश्न')}
                    />
                    <View style={styles.goalTextWrap}>
                      <Text
                        style={[
                          styles.goalHeadline,
                          {
                            color: colors.text,
                            fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
                          },
                        ]}
                      >
                        {t('Daily Practice Target', 'दैनिक अभ्यास लक्ष्य')}
                      </Text>
                      <Text style={[styles.goalSubtext, { color: colors.muted }]}>
                        {t(
                          "Consistent daily practice of 20 questions increases exam retention by 3.5×. Complete your first warm-up above to start today's goal!",
                          'रोज़ाना 20 प्रश्नों का अभ्यास परीक्षा में सफलता की संभावना 3.5 गुना बढ़ाता है। आज का लक्ष्य शुरू करने के लिए ऊपर दिया वार्म-अप पूरा करें!'
                        )}
                      </Text>
                    </View>
                  </View>
                </Card>

                {/* Target Exam Series Preview */}
                <View style={styles.sectionArea}>
                  <Text
                    style={[
                      styles.sectionHeaderTitle,
                      {
                        color: colors.text,
                        fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
                      },
                    ]}
                  >
                    {currentExamInfo.shortName} Test Series
                  </Text>
                  <Text style={[styles.sectionHeaderSubtitle, { color: colors.muted }]}>
                    {isSubscribed
                      ? 'Access full CBT mock tests, official solved papers, and practice drills.'
                      : 'Explore free sample papers and official CBT mocks.'}
                  </Text>

                  <View style={{ marginTop: 14 }}>
                    <SeriesCard
                      id={examMode}
                      title={currentExamInfo.fullName}
                      description={currentExamInfo.tagline}
                      testCount={20}
                      isOwned={isSubscribed}
                      price={activeSeriesPrice}
                      originalPrice={activeSeriesOriginal}
                      onPress={() => router.push('/test-list')}
                    />
                  </View>

                  {/* 2 Free Sample Mock Tests directly on Home for new users */}
                  {renderSuggestedPapers(t('2 Free Sample Mock Tests', '2 मुफ़्त सैंपल मॉक टेस्ट'))}
                  {renderImportantQuizzes()}
                </View>

                {/* Book Preorders Promo */}
                {renderBookPreorderBanner()}

                {/* Single Offer / Upgrade Card (shown until user owns Lifetime / highest tier, and only when checkout is allowed) */}
                {showUpgradeOffers && (
                  <OfferCard
                    cardHeading={isSubscribed ? 'Upgrade your pass' : 'Get the full series'}
                    seriesName={
                      isSubscribed
                        ? 'Upgrade to Combo, Pro or Lifetime (₹299)'
                        : examMode === 'pgt' || examMode === 'tgt'
                        ? `${currentExamInfo.shortName} Complete Pass 2026`
                        : `${currentExamInfo.shortName} Plans — Starting ₹49`
                    }
                    description={
                      isSubscribed
                        ? 'Unlock Daily Study PDFs, Video Lectures, or switch to Lifetime access.'
                        : currentExamInfo.tagline
                    }
                    originalPrice={activeSeriesOriginal}
                    currentPrice={activeSeriesPrice}
                    planId={
                      isSubscribed
                        ? 'lifetime'
                        : examMode === 'pgt'
                        ? 'pgt-series'
                        : examMode === 'tgt'
                        ? 'tgt-series'
                        : 'mocks_monthly'
                    }
                    ctaLabel={
                      isSubscribed
                        ? 'Upgrade Plan'
                        : examMode === 'pgt' || examMode === 'tgt'
                        ? undefined
                        : 'View all plans (from ₹49)'
                    }
                    onPressUnlock={() => router.push('/premium' as any)}
                    features={[
                      'All 150+ Full-length CBT mocks (₹49 Mocks Pass)',
                      'Daily Study PDFs & Chapterwise Mocks (₹49 Notes Pass)',
                      'Both Mocks + Daily PDFs Combo (₹99 Combo)',
                      'Video Lectures (₹199 Pro) or Lifetime (₹299)',
                    ]}
                  />
                )}
              </View>
            ) : (
              /* 3. BUYER OR USER WITH PAST ATTEMPTS */
              <View style={styles.returningUserContainer}>
                {/* A. Continue Unfinished Test Card */}
                {hasActiveResume && (
                  <Card isHero style={styles.continueCard}>
                    <View style={styles.continueBadge}>
                      <Clock size={13} color={colors.accent} />
                      <Text style={[styles.continueBadgeText, { color: colors.text }]}>
                        IN-PROGRESS SESSION
                      </Text>
                    </View>

                    <Text
                      style={[
                        styles.continueTitle,
                        {
                          color: colors.text,
                          fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {activeTests[0].testTitle || 'Mock Examination'}
                    </Text>

                    <Text style={[styles.continueMeta, { color: colors.muted }]}>
                      Question {activeTests[0].currentQuestionIndex + 1} of{' '}
                      {activeTests[0].totalQuestions || 100} · {Math.round(activeTests[0].timeRemaining / 60)} mins remaining
                    </Text>

                    <View style={styles.continueActionRow}>
                      <Button
                        title="Resume Test"
                        variant="primary"
                        size="md"
                        onPress={() =>
                          router.push({
                            pathname: '/mock-test',
                            params: {
                              testId: activeTests[0].testId,
                              resume: 'true',
                              filename: activeTests[0].filename,
                            },
                          } as any)
                        }
                        iconRight={<ArrowRight size={15} color={colors.accentText} />}
                      />
                    </View>
                  </Card>
                )}

                {/* B. Recommended Next */}
                <SpotlightTarget id="home-hero-cta">
                  <Card style={styles.recommendedCard}>
                  <View style={styles.recommendedHeader}>
                    <Sparkles size={16} color={colors.accent} />
                    <Text style={[styles.recommendedLabel, { color: colors.muted }]}>
                      {t('RECOMMENDED NEXT', 'अगला सुझाव')}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.recommendedTitle,
                      {
                        color: colors.text,
                        fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
                      },
                    ]}
                  >
                    {weakTopics.length > 0
                      ? t(`Target Weak Area: ${weakTopics[0].topic}`, `कमज़ोर विषय सुधारें: ${weakTopics[0].topic}`)
                      : t(`Next Full CBT Mock for ${currentExamInfo.shortName}`, `${currentExamInfo.shortName} का अगला फुल CBT मॉक`)}
                  </Text>

                  <Text style={[styles.recommendedSub, { color: colors.muted }]}>
                    {weakTopics.length > 0
                      ? t(
                          `Your current accuracy in this topic is ${Math.round(weakTopics[0].accuracy)}%. Practice 10 targeted questions to strengthen your score.`,
                          `इस विषय में आपकी सटीकता ${Math.round(weakTopics[0].accuracy)}% है। स्कोर बढ़ाने के लिए 10 प्रश्नों का अभ्यास करें।`
                        )
                      : t(
                          'Maintain your test-taking pace with realistic exam timing and live rank analytics.',
                          'असली परीक्षा के समय और लाइव रैंक एनालिटिक्स के साथ अपनी गति बनाए रखें।'
                        )}
                  </Text>

                  <View style={styles.recommendedButtonRow}>
                    <Button
                      title={
                        weakTopics.length > 0
                          ? t('Drill This Topic', 'इस टॉपिक का अभ्यास करें')
                          : t('Start Next Mock', 'अगला मॉक शुरू करें')
                      }
                      variant={hasActiveResume ? 'secondary' : 'primary'}
                      size="sm"
                      onPress={() =>
                        weakTopics.length > 0
                          ? router.push({
                              pathname: '/practice',
                              params: { topic: weakTopics[0].topic },
                            } as any)
                          : router.push('/test-list')
                      }
                      iconRight={<ChevronRight size={14} color={hasActiveResume ? colors.text : colors.accentText} />}
                    />
                  </View>
                  </Card>
                </SpotlightTarget>

                {/* C. Compact Progress Strip */}
                <Card noPadding style={styles.progressStripCard}>
                  <View style={styles.progressStrip}>
                    <View style={styles.progressStripCell}>
                      <Text style={[styles.progressStripVal, { color: colors.text }]}>
                        {overallAccuracy}%
                      </Text>
                      <Text style={[styles.progressStripLbl, { color: colors.muted }]}>
                        Accuracy
                      </Text>
                    </View>

                    <View style={styles.progressStripCell}>
                      <Text style={[styles.progressStripVal, { color: colors.text }]}>
                        {totalAttemptedQuestions}
                      </Text>
                      <Text style={[styles.progressStripLbl, { color: colors.muted }]}>
                        Questions
                      </Text>
                    </View>

                    <View style={styles.progressStripCell}>
                      <Text style={[styles.progressStripVal, { color: colors.text }]}>
                        {totalMinutesSpent}m
                      </Text>
                      <Text style={[styles.progressStripLbl, { color: colors.muted }]}>
                        Study Time
                      </Text>
                    </View>

                    <View style={styles.progressStripCell}>
                      <Text style={[styles.progressStripVal, { color: colors.accent }]}>
                        {streakInfo.currentStreak}d
                      </Text>
                      <Text style={[styles.progressStripLbl, { color: colors.muted }]}>
                        {t('Streak', 'स्ट्रीक')}
                      </Text>
                    </View>
                  </View>
                </Card>

                {/* D. Recent Tests */}
                <View style={styles.sectionArea}>
                  <View style={styles.sectionHeaderRow}>
                    <Text
                      style={[
                        styles.sectionHeaderTitle,
                        {
                          color: colors.text,
                          fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
                        },
                      ]}
                    >
                      Recent Mock Attempts
                    </Text>
                    <TouchableOpacity onPress={() => router.push('/progress')}>
                      <Text style={[styles.viewAllText, { color: colors.accent }]}>
                        View all
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.recentList}>
                    {testHistory.slice(0, 4).map((item, idx) => (
                      <Card
                        key={idx}
                        style={styles.recentCard}
                        onPress={() =>
                          router.push({
                            pathname: '/test-result',
                            params: { attemptId: item.attemptId || item.id },
                          } as any)
                        }
                      >
                        <View style={styles.recentCardLeft}>
                          <Text style={[styles.recentTitle, { color: colors.text }]} numberOfLines={1}>
                            {item.testTitle || 'Mock Examination'}
                          </Text>
                          <Text style={[styles.recentMeta, { color: colors.muted }]}>
                            {item.date ? new Date(item.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'Recently'} · {Math.round(item.accuracy || 0)}% score
                          </Text>
                        </View>

                        <View style={styles.recentCardRight}>
                          <Pill
                            label={item.accuracy !== undefined ? `${Math.round(item.accuracy)}%` : 'Done'}
                            variant={item.accuracy && item.accuracy >= 50 ? 'owned' : 'danger'}
                          />
                          <ChevronRight size={14} color={colors.muted} />
                        </View>
                      </Card>
                    ))}
                  </View>
                </View>

                {/* Book Preorders Banner */}
                {renderBookPreorderBanner()}

                {/* Daily PDFs, Chapterwise Mocks & Free UPPCS 2026 Highlight */}
                <Card
                  style={{
                    padding: 16,
                    marginBottom: 20,
                    borderColor: colors.accent,
                    borderWidth: 1.5,
                    backgroundColor: colors.surface,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <BookOpen size={18} color={colors.accent} />
                      <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>
                        Daily Study PDFs, Chapterwise Mocks & Video Lectures
                      </Text>
                    </View>
                    <Pill label="NEW • DAY 1 FREE" variant="accent" />
                  </View>
                  <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 19, marginBottom: 12 }}>
                    Read Day 1 RTE Act 2009 Notes & attempt the 64-Q Mock FREE — or try yesterday’s UPPCS Prelims 2026 GS-I (150 Qs Solved)! Upgrade starting at ₹49/mo (Mocks), ₹49/mo (Notes), ₹99/mo (Combo), ₹199/mo (+ Video Lectures), or ₹299 Lifetime.
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <Button
                      title="Open Daily Notes & PDFs"
                      variant="primary"
                      size="sm"
                      onPress={() => router.push('/daily-notes' as any)}
                    />
                    <Button
                      title="Free UPPCS 2026 (150 Qs)"
                      variant="secondary"
                      size="sm"
                      onPress={() =>
                        router.push({
                          pathname: '/mock-test',
                          params: {
                            filename: 'uppsc/uppcs_prelims_2026_gs1.json',
                            title: 'UPPCS Prelims 2026 GS Paper-I (06 Dec 2026)',
                          },
                        } as any)
                      }
                    />
                    <Button
                      title={isSubscribed ? 'Upgrade Plan (Notes / Video)' : 'See Plans (From ₹49)'}
                      variant="secondary"
                      size="sm"
                      onPress={() => router.push('/premium' as any)}
                    />
                  </View>
                </Card>

                {/* Suggested Mock Papers for returning users */}
                {renderSuggestedPapers(t('Suggested Mock Papers', 'सुझाए गए मॉक पेपर'))}
                {renderImportantQuizzes()}

                {/* Shown until user owns Lifetime / highest tier */}
                {!isHighestTier && (
                  <View style={{ marginTop: 24 }}>
                    <OfferCard
                      cardHeading={isSubscribed ? 'Upgrade your pass' : 'Unlock unlimited full mocks'}
                      seriesName={
                        isSubscribed
                          ? 'Upgrade to Combo, Pro or Lifetime (₹299)'
                          : examMode === 'pgt' || examMode === 'tgt'
                          ? `${currentExamInfo.shortName} Complete Pass`
                          : `${currentExamInfo.shortName} Plans — Starting ₹49`
                      }
                      description={
                        isSubscribed
                          ? 'Unlock Daily Study PDFs, Video Lectures, or switch to Lifetime access.'
                          : 'Get complete access to Daily PDFs, full-length mocks, solved previous papers, and video lectures.'
                      }
                      originalPrice={activeSeriesOriginal}
                      currentPrice={activeSeriesPrice}
                      planId={
                        isSubscribed
                          ? 'lifetime'
                          : examMode === 'pgt'
                          ? 'pgt-series'
                          : examMode === 'tgt'
                          ? 'tgt-series'
                          : 'mocks_monthly'
                      }
                      ctaLabel={
                        isSubscribed
                          ? 'Upgrade Plan'
                          : examMode === 'pgt' || examMode === 'tgt'
                          ? undefined
                          : 'View all plans (from ₹49)'
                      }
                      onPressUnlock={() => router.push('/premium' as any)}
                      features={[
                        'All official previous year solved papers',
                        'Full-length timed CBT mock tests with rank prediction',
                        'Step-by-step explanations for all questions',
                        'Topic-wise weakness & accuracy analytics',
                      ]}
                    />
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Desktop Right Rail */}
          {isDesktop && hasPastAttempts && (
            <View style={styles.desktopRailColumn}>
              {/* 7-Day Streak Week Dots */}
              <Card style={styles.railCard}>
                <View style={[styles.railHeaderRow, { justifyContent: 'space-between' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Calendar size={15} color={colors.accent} />
                    <Text style={[styles.railTitle, { color: colors.text }]}>
                      {t('Study Streak', 'स्टडी स्ट्रीक')}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: colors.accent }}>
                    {streakInfo.currentStreak}d
                  </Text>
                </View>

                <View style={styles.streakDotsRow}>
                  {WEEK_DAYS.map((day, idx) => {
                    const isDone = streakInfo.weeklyStreakDays[idx];
                    const isToday = idx === streakInfo.todayWeekIdx;
                    return (
                      <View key={idx} style={styles.streakDayColumn}>
                        <View
                          style={[
                            styles.streakDot,
                            {
                              backgroundColor: isDone ? colors.success : colors.surface2,
                              borderColor: isDone
                                ? colors.success
                                : isToday
                                ? colors.accent
                                : colors.line,
                            },
                          ]}
                        >
                          {isDone && <CheckCircle2 size={10} color={colors.white} />}
                        </View>
                        <Text
                          style={[
                            styles.streakDayLabel,
                            {
                              color: isToday ? colors.accent : colors.muted,
                              fontWeight: isToday ? '700' : '500',
                            },
                          ]}
                        >
                          {day}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </Card>

              {/* Weak Topics Rail */}
              {weakTopics.length > 0 && (
                <Card style={styles.railCard}>
                  <View style={styles.railHeaderRow}>
                    <Target size={15} color={colors.danger} />
                    <Text style={[styles.railTitle, { color: colors.text }]}>Focus Areas</Text>
                  </View>
                  <Text style={[styles.railSub, { color: colors.muted }]}>
                    Your lowest accuracy topics. Practice drills are ready:
                  </Text>

                  <View style={styles.weakList}>
                    {weakTopics.slice(0, 3).map((w, idx) => (
                      <View key={idx} style={[styles.weakRow, { borderBottomColor: colors.line }]}>
                        <View style={{ flex: 1, marginRight: 8 }}>
                          <Text style={[styles.weakName, { color: colors.text }]} numberOfLines={1}>
                            {w.topic}
                          </Text>
                          <Text style={[styles.weakAcc, { color: colors.danger }]}>
                            {Math.round(w.accuracy)}% accuracy
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.weakDrillBtn, { backgroundColor: colors.surface2, borderColor: colors.line }]}
                          onPress={() =>
                            router.push({
                              pathname: '/practice',
                              params: { topic: w.topic },
                            } as any)
                          }
                        >
                          <Text style={[styles.weakDrillBtnText, { color: colors.text }]}>
                            Drill
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                </Card>
              )}
            </View>
          )}
        </View>
        <LegalFooter />
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  centerLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 14,
    fontSize: 14.5,
    fontWeight: '500',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  contentLayoutRow: {
    flexDirection: 'row',
    gap: 24,
  },
  mainFeedColumn: {
    flex: 1,
  },
  desktopRailColumn: {
    width: 280,
    gap: 16,
  },
  zeroStateContainer: {
    gap: 20,
  },
  returningUserContainer: {
    gap: 20,
  },
  warmUpCard: {
    padding: 24,
  },
  warmUpBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  warmUpBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  warmUpTitle: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginBottom: 8,
  },
  warmUpSub: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
  },
  warmUpActionRow: {
    alignSelf: 'flex-start',
  },
  goalCard: {
    padding: 20,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  goalTextWrap: {
    flex: 1,
  },
  goalHeadline: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 4,
  },
  goalSubtext: {
    fontSize: 13,
    lineHeight: 18,
  },
  sectionArea: {
    marginTop: 6,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionHeaderTitle: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  sectionHeaderSubtitle: {
    fontSize: 13.5,
    marginTop: 2,
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '600',
  },
  continueCard: {
    padding: 22,
  },
  continueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  continueBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  continueTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 4,
  },
  continueMeta: {
    fontSize: 13,
    marginBottom: 16,
  },
  continueActionRow: {
    alignSelf: 'flex-start',
  },
  recommendedCard: {
    padding: 20,
  },
  recommendedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  recommendedLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  recommendedTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
  },
  recommendedSub: {
    fontSize: 13.5,
    lineHeight: 19,
    marginBottom: 16,
  },
  recommendedButtonRow: {
    alignSelf: 'flex-start',
  },
  progressStripCard: {
    padding: 0,
    overflow: 'hidden',
  },
  progressStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 18,
  },
  progressStripCell: {
    alignItems: 'center',
    flex: 1,
  },
  progressStripVal: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  progressStripLbl: {
    fontSize: 12,
    marginTop: 2,
  },
  recentList: {
    gap: 10,
  },
  recentCard: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recentCardLeft: {
    flex: 1,
    marginRight: 12,
  },
  recentTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 3,
  },
  recentMeta: {
    fontSize: 12.5,
  },
  recentCardRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  railCard: {
    padding: 16,
  },
  railHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  railTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  railSub: {
    fontSize: 12.5,
    lineHeight: 17,
    marginBottom: 10,
  },
  streakDotsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  streakDayColumn: {
    alignItems: 'center',
    gap: 6,
  },
  streakDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakDayLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  weakList: {
    gap: 10,
  },
  weakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  weakName: {
    fontSize: 13,
    fontWeight: '600',
  },
  weakAcc: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 1,
  },
  weakDrillBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  weakDrillBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
