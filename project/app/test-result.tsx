import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import {
  RotateCcw,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  XCircle,
  HelpCircle,
  AlertCircle,
  Bookmark,
  MessageSquare,
  Award,
  Clock,
  Target,
  Sparkles,
  Zap,
  BookOpen,
  BarChart2,
  Share2,
  FileText,
  Globe,
  X,
  Check,
  AlertTriangle,
} from 'lucide-react-native';
import { shareScoreOnWhatsApp } from '@/utils/whatsapp-share';
import ReportQuestionModal, { ReportQuestionTarget } from '@/components/chalkboard/ReportQuestionModal';
import SSCCGLService, {
  TestAnalytics,
  ParsedMockTest,
  ParsedQuestion,
} from '@/services/ssc-cgl-service';
import { TestProgressService, TestResult } from '@/services/test-progress-service';
import { addBookmark, buildBookmarkPayload } from '@/services/bookmark-service';
import { useAuth } from '@/context/auth-context';
import { useSub } from '@/context/subscription-context';
import { canInitiateCheckout } from '@/config/checkout-policy';
import { useExam } from '@/context/exam-context';
import { useLanguage } from '@/context/language-context';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import {
  extractTestTopicAndSubject,
  resolveQuestionTopic,
  formatCleanTestTitle,
} from '@/utils/topic-resolver';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Button from '@/components/chalkboard/Button';
import Pill from '@/components/chalkboard/Pill';
import Chip from '@/components/chalkboard/Chip';
import TopicBar from '@/components/chalkboard/TopicBar';
import ProgressRing from '@/components/chalkboard/ProgressRing';
import { maybePromptCommunity } from '@/components/chalkboard/CommunityPromptModal';
import OfferCard from '@/components/chalkboard/OfferCard';
import FormattedQuestionText from '@/components/chalkboard/FormattedQuestionText';

const cleanHtml = (text?: string): string => {
  if (!text) return '';
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
};

export default function TestResultScreen() {
  const params = useLocalSearchParams();
  const attemptId = params.attemptId as string;
  const testId = params.testId as string;

  const { colors, typography, radii } = useChalkboardTheme();
  const { user } = useAuth();
  const { isSubscribed } = useSub();
  const { examMode } = useExam();
  const { testLanguage } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<TestResult | null>(null);
  const [paper, setPaper] = useState<ParsedMockTest | null>(null);
  const [activeReviewFilter, setActiveReviewFilter] = useState<
    'all' | 'correct' | 'wrong' | 'unattempted' | 'bookmarked'
  >('all');
  const [bookmarkedSet, setBookmarkedSet] = useState<Set<string>>(new Set());
  const [reportTarget, setReportTarget] = useState<ReportQuestionTarget | null>(null);
  const [resultViewMode, setResultViewMode] = useState<'solutions' | 'topics'>('solutions');
  const [reviewLang, setReviewLang] = useState<'english' | 'hindi'>(
    testLanguage === 'hindi' ? 'hindi' : 'english'
  );
  const [showSubModal, setShowSubModal] = useState(false);
  const subModalTriggeredRef = React.useRef(false);

  useEffect(() => {
    if (!loading && result && !isSubscribed && !subModalTriggeredRef.current) {
      subModalTriggeredRef.current = true;
      const timer = setTimeout(() => setShowSubModal(true), 900);
      return () => clearTimeout(timer);
    }
  }, [loading, result, isSubscribed]);

  // Load analytics & paper
  useEffect(() => {
    let isCancelled = false;

    const loadResultData = async () => {
      try {
        setLoading(true);

        // 1. Fetch result
        let res: TestResult | undefined;
        if (attemptId) {
          res = await TestProgressService.getTestResult(attemptId);
        }

        if (!res && attemptId) {
          const memoryAnalytics = SSCCGLService.getAnalytics(attemptId);
          if (memoryAnalytics) {
            res = {
              ...memoryAnalytics,
              date: new Date().toISOString(),
            } as any;
          }
        }

        if (!res && attemptId) {
          const history = await TestProgressService.getTestHistory();
          res = history.find((h) => h.attemptId === attemptId || h.id === attemptId);
        }

        if (!res) {
          res = await TestProgressService.getLatestTestResult();
        }

        if (isCancelled) return;
        if (res) setResult(res);

        // 2. Fetch paper (check cached graded paper first so we preserve answers/explanations and don't re-consume quota)
        const targetFilename = (res as any)?.filename || (params.filename as string);
        const targetTestId = res?.testId || testId;

        let loadedPaper: ParsedMockTest | null = await SSCCGLService.getCachedGradedPaper(
          targetTestId,
          targetFilename
        );

        if (!loadedPaper && targetFilename) {
          try {
            loadedPaper = await SSCCGLService.fetchPaper(targetFilename);
          } catch {}
        }

        if (!loadedPaper && targetTestId) {
          try {
            loadedPaper = await SSCCGLService.fetchPaperById(targetTestId);
          } catch {}
        }

        if (isCancelled) return;
        if (loadedPaper) setPaper(loadedPaper);
        maybePromptCommunity().catch(() => {});
      } catch (err) {
        console.error('Error loading result:', err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    loadResultData();

    return () => {
      isCancelled = true;
    };
  }, [attemptId, testId]);

  // Aggregate questions with user's attempt answers
  const allQuestions = useMemo(() => {
    if (!paper) return [];
    return paper.sections.flatMap((s) => s.questions);
  }, [paper]);

  const questionsWithStatus = useMemo(() => {
    if (!result) return [];

    const answersMap: Record<string, number> = {};
    if (result.answers && Array.isArray(result.answers)) {
      result.answers.forEach((ans: any) => {
        answersMap[ans.questionId] = ans.selectedOption;
      });
    } else if (result.questionStates) {
      Object.keys(result.questionStates).forEach((qId) => {
        const qs = result.questionStates![qId];
        if (qs.selectedOption !== null && qs.selectedOption !== undefined) {
          answersMap[qId] = qs.selectedOption;
        }
      });
    }

    return allQuestions.map((q, idx) => {
      const selected = answersMap[q.id];
      const hasAnswered = selected !== null && selected !== undefined && selected !== -1;
      const isCorrect = hasAnswered && selected === q.correctAnswerIndex;
      const isWrong = hasAnswered && selected !== q.correctAnswerIndex;
      const isUnattempted = !hasAnswered;

      return {
        ...q,
        globalIndex: idx + 1,
        selectedOption: selected ?? -1,
        hasAnswered,
        isCorrect,
        isWrong,
        isUnattempted,
      };
    });
  }, [allQuestions, result]);

  // Topic Breakdown
  const topicStats = useMemo(() => {
    const map: Record<string, { topic: string; total: number; correct: number }> = {};

    questionsWithStatus.forEach((q) => {
      const top = resolveQuestionTopic(q, q.sectionId, paper?.title);
      if (!map[top]) {
        map[top] = { topic: top, total: 0, correct: 0 };
      }
      map[top].total++;
      if (q.isCorrect) map[top].correct++;
    });

    return Object.values(map)
      .map((item) => ({
        ...item,
        accuracy: item.total > 0 ? (item.correct / item.total) * 100 : 0,
      }))
      .sort((a, b) => a.accuracy - b.accuracy);
  }, [questionsWithStatus, paper]);

  // Weak topics (<50% accuracy)
  const weakTopics = useMemo(() => {
    return topicStats.filter((t) => t.accuracy < 50);
  }, [topicStats]);

  // Satisfactory / Strong topics (>=50% accuracy)
  const strongTopics = useMemo(() => {
    return topicStats.filter((t) => t.accuracy >= 50);
  }, [topicStats]);

  // Filtered Review List
  const filteredQuestions = useMemo(() => {
    return questionsWithStatus.filter((q) => {
      if (activeReviewFilter === 'correct') return q.isCorrect;
      if (activeReviewFilter === 'wrong') return q.isWrong;
      if (activeReviewFilter === 'unattempted') return q.isUnattempted;
      if (activeReviewFilter === 'bookmarked') return bookmarkedSet.has(q.id);
      return true;
    });
  }, [questionsWithStatus, activeReviewFilter, bookmarkedSet]);

  const handleToggleBookmark = (q: any) => {
    const next = new Set(bookmarkedSet);
    if (next.has(q.id)) {
      next.delete(q.id);
    } else {
      next.add(q.id);
      if (user?.uid) {
        addBookmark(
          buildBookmarkPayload(q, displayTestTitle || result?.testTitle || 'Mock Exam')
        ).catch(() => {});
      }
    }
    setBookmarkedSet(next);
  };

  const handleAskAI = (q: any) => {
    const textPrompt = `I need help understanding this exam question:\n\nQuestion: ${cleanHtml(q.questionText)}\n\nMy Answer: Option ${String.fromCharCode(65 + q.selectedOption)}\nCorrect Answer: Option ${String.fromCharCode(65 + q.correctAnswerIndex)}\n\nExplanation: ${cleanHtml(typeof q.explanation === 'string' ? q.explanation : q.explanation?.english)}\n\nPlease explain why my answer is wrong and teach me the core concept.`;
    router.push({
      pathname: '/assistant',
      params: { prefill: textPrompt },
    } as any);
  };

  if (loading) {
    return (
      <View style={[styles.centerLoading, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={[styles.loadingText, { color: colors.muted }]}>
          Computing performance analytics...
        </Text>
      </View>
    );
  }

  if (!result) {
    return (
      <View style={[styles.centerLoading, { backgroundColor: colors.bg, padding: 24 }]}>
        <AlertCircle size={48} color={colors.danger} />
        <Text style={[styles.loadingText, { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: 16 }]}>
          Unable to Load Test Result
        </Text>
        <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 8, marginBottom: 24, fontSize: 14 }}>
          We couldn't retrieve the analytics for this attempt. It may have already been saved to your history.
        </Text>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TouchableOpacity
            style={{
              paddingVertical: 12,
              paddingHorizontal: 20,
              borderRadius: 8,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.line,
            }}
            onPress={() => router.replace('/test-history' as any)}
          >
            <Text style={{ color: colors.text, fontWeight: '600' }}>View Test History</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={{
              paddingVertical: 12,
              paddingHorizontal: 20,
              borderRadius: 8,
              backgroundColor: colors.accent,
            }}
            onPress={() => router.replace('/(tabs)/practice')}
          >
            <Text style={{ color: colors.accentText || '#1b1500', fontWeight: '600' }}>Back to Tests</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const sectionTotals = (result.sectionAnalytics || []).reduce(
    (acc, s) => ({
      correct: acc.correct + (s.correct || 0),
      incorrect: acc.incorrect + (s.incorrect || 0),
      skipped: acc.skipped + (s.skipped || 0),
      attempted: acc.attempted + (s.attempted || 0),
    }),
    { correct: 0, incorrect: 0, skipped: 0, attempted: 0 }
  );
  const sectionTotalQuestions =
    sectionTotals.correct + sectionTotals.incorrect + sectionTotals.skipped;

  const accuracy = Math.round(result.accuracy || 0);
  const totalQuestions =
    result.totalQuestions || questionsWithStatus.length || sectionTotalQuestions;
  const correctCount =
    result.totalCorrect ??
    (questionsWithStatus.length > 0
      ? questionsWithStatus.filter((q) => q.isCorrect).length
      : sectionTotals.correct);
  const incorrectCount =
    result.totalIncorrect ??
    (questionsWithStatus.length > 0
      ? questionsWithStatus.filter((q) => q.isWrong).length
      : sectionTotals.incorrect);
  const unattemptedCount =
    result.totalUnattempted ??
    (questionsWithStatus.length > 0
      ? questionsWithStatus.filter((q) => q.isUnattempted).length
      : sectionTotals.skipped);

  const matchedAnsweredCount = questionsWithStatus.filter((q) => q.hasAnswered).length;
  const isLegacyPaperMismatch =
    questionsWithStatus.length > 0 &&
    matchedAnsweredCount === 0 &&
    (correctCount > 0 || incorrectCount > 0);

  const timeMinutes = Math.round((result.timeTaken || 0) / 60);

  const displayTestTitle = formatCleanTestTitle(
    result.testTitle || paper?.title || '',
    (params.filename as string) || (result as any)?.filename || (paper as any)?.filename
  );

  // Performance Tier Message
  let tierTitle = 'Good base to build on';
  let tierDesc =
    'You demonstrated clear understanding of syllabus fundamentals. Focused practice on weak topics will help clear the merit cutoff.';
  if (accuracy >= 80) {
    tierTitle = 'Strong start!';
    tierDesc =
      'Outstanding score! Your conceptual foundation is exceptionally strong. Maintain your speed with full-length mocks.';
  } else if (accuracy < 40) {
    tierTitle = 'Plenty of room to grow';
    tierDesc =
      'Identifying your weak areas early is the most valuable part of mock practice. Review missed explanations carefully.';
  }

  return (
    <AppShell maxWidth={840}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Back Link */}
        <TouchableOpacity
          style={styles.backLink}
          onPress={() => router.push('/test-list')}
          activeOpacity={0.7}
        >
          <ArrowLeft size={15} color={colors.muted} />
          <Text style={[styles.backLinkText, { color: colors.muted }]}>
            Back to test series
          </Text>
        </TouchableOpacity>

        {/* Test Title Header */}
        {displayTestTitle ? (
          <View style={{ marginBottom: 14 }}>
            <Text
              style={{
                fontSize: 20,
                fontWeight: '700',
                color: colors.text,
                fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
                letterSpacing: -0.3,
              }}
            >
              {displayTestTitle}
            </Text>
          </View>
        ) : null}

        {/* Section 1: Score & Performance Summary Card */}
        <Card style={styles.scoreCard}>
          <View style={styles.scoreSummaryRow}>
            {/* Score Ring */}
            <ProgressRing
              percentage={accuracy}
              size={120}
              strokeWidth={9}
              label={`${accuracy}%`}
              sublabel="Accuracy"
            />

            <View style={styles.scoreTextColumn}>
              <View style={styles.badgeRow}>
                <Pill label="OFFICIAL EVALUATION" variant="neutral" />
              </View>

              <Text
                style={[
                  styles.tierHeadline,
                  {
                    color: colors.text,
                    fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
                  },
                ]}
              >
                {tierTitle}
              </Text>
              <Text style={[styles.tierSubtext, { color: colors.muted }]}>
                {tierDesc}
              </Text>

              {/* Metric Chips */}
              <View style={styles.metricChipsRow}>
                <View style={[styles.metricChip, { backgroundColor: colors.surface2 }]}>
                  <Target size={13} color={colors.muted} />
                  <Text style={[styles.metricChipText, { color: colors.text }]}>
                    {correctCount} / {totalQuestions} Correct
                  </Text>
                </View>

                {(result.overallScore !== undefined || (result as any).score !== undefined) && (
                  <View style={[styles.metricChip, { backgroundColor: colors.surface2 }]}>
                    <Award size={13} color={colors.accent} />
                    <Text style={[styles.metricChipText, { color: colors.text }]}>
                      {Math.round((result.overallScore ?? (result as any).score ?? 0) * 10) / 10} / {result.totalMarks || (result as any).maxScore || paper?.totalMarks || (totalQuestions * 2.5)} Marks
                    </Text>
                  </View>
                )}

                <View style={[styles.metricChip, { backgroundColor: colors.surface2 }]}>
                  <Clock size={13} color={colors.muted} />
                  <Text style={[styles.metricChipText, { color: colors.text }]}>
                    {timeMinutes} mins spent
                  </Text>
                </View>

                {result.rank && (
                  <View style={[styles.metricChip, { backgroundColor: colors.surface2 }]}>
                    <Award size={13} color={colors.accent} />
                    <Text style={[styles.metricChipText, { color: colors.text }]}>
                      Rank #{result.rank}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>

          {/* Quick Stats Strip */}
          <View style={[styles.statsStrip, { borderTopColor: colors.line }]}>
            <View style={styles.statCell}>
              <Text style={[styles.statVal, { color: colors.success }]}>
                {correctCount}
              </Text>
              <Text style={[styles.statLbl, { color: colors.muted }]}>Correct</Text>
            </View>

            <View style={styles.statCell}>
              <Text style={[styles.statVal, { color: colors.danger }]}>
                {incorrectCount}
              </Text>
              <Text style={[styles.statLbl, { color: colors.muted }]}>Incorrect</Text>
            </View>

            <View style={styles.statCell}>
              <Text style={[styles.statVal, { color: colors.muted }]}>
                {unattemptedCount}
              </Text>
              <Text style={[styles.statLbl, { color: colors.muted }]}>Unattempted</Text>
            </View>

            <View style={styles.statCell}>
              <Text style={[styles.statVal, { color: colors.text }]}>
                {totalQuestions}
              </Text>
              <Text style={[styles.statLbl, { color: colors.muted }]}>Total Questions</Text>
            </View>
          </View>
        </Card>

        {/* Section 2: Action Buttons */}
        <View style={styles.primaryActionRow}>
          <Button
            title="Retake Mock Test"
            variant="secondary"
            size="md"
            onPress={() =>
              router.push({
                pathname: '/mock-test',
                params: { testId, filename: (result as any).filename },
              } as any)
            }
            icon={<RotateCcw size={15} color={colors.text} />}
            style={{ flexGrow: 1, flexBasis: '45%', minWidth: 148 }}
          />

          {weakTopics.length > 0 && (
            <Button
              title="Drill Weak Topics"
              variant="primary"
              size="md"
              onPress={() =>
                router.push({
                  pathname: '/practice',
                  params: { topic: weakTopics[0].topic },
                } as any)
              }
              icon={<Zap size={15} color={colors.accentText} />}
              style={{ flexGrow: 1, flexBasis: '45%', minWidth: 148 }}
            />
          )}

          <Button
            title="Share on WhatsApp"
            variant="secondary"
            size="md"
            onPress={() =>
              shareScoreOnWhatsApp({
                testTitle: displayTestTitle || 'Mock Test',
                percentage: accuracy,
                examCategory: examMode === 'all' ? 'upsc' : examMode,
              })
            }
            icon={<Share2 size={15} color={colors.success} />}
            style={{ flexGrow: 1, flexBasis: '45%', minWidth: 148 }}
          />
          {params.filename ? (
            <Button
              title="Download PDF"
              variant="secondary"
              size="md"
              onPress={async () => {
                try {
                  const PaperService = (await import('@/services/paper-service')).default;
                  const url = await PaperService.fetchProtectedMockPdfUrl(String(params.filename));
                  if (Platform.OS === 'web' && typeof window !== 'undefined') {
                    window.open(url, '_blank', 'noopener,noreferrer');
                  } else {
                    const { Linking } = await import('react-native');
                    await Linking.openURL(url);
                  }
                } catch (err: any) {
                  const msg = err?.message || 'Unable to download PDF';
                  if (Platform.OS === 'web' && typeof window !== 'undefined') {
                    window.alert(msg);
                  }
                }
              }}
              icon={<FileText size={15} color={colors.text} />}
              style={{ flexGrow: 1, flexBasis: '45%', minWidth: 148 }}
            />
          ) : null}
        </View>

        {/* Post-Submission Subscription Promo Banner */}
        {!isSubscribed && canInitiateCheckout() && (
          <Card
            style={{
              padding: 16,
              marginBottom: 16,
              borderColor: colors.accent,
              borderWidth: 1.5,
              backgroundColor: colors.surface,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Sparkles size={18} color={colors.accent} />
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text, flex: 1 }}>
                Enjoyed this test? Unlock Full Preparation Starting at ₹49/month!
              </Text>
            </View>
            <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 19, marginBottom: 12 }}>
              Choose ₹49/mo (All Mock Tests), ₹49/mo (Daily PDFs & Chapterwise Mocks), ₹99/mo (Both Notes + All Mocks), ₹199/mo (+ Daily Video Lectures), or ₹299 for Complete Lifetime Access!
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Button
                title="₹49/mo Notes"
                variant="secondary"
                size="sm"
                onPress={() => router.push({ pathname: '/premium', params: { plan: 'notes_monthly' } } as any)}
              />
              <Button
                title="₹99/mo Both (Notes + Mocks)"
                variant="primary"
                size="sm"
                onPress={() => router.push({ pathname: '/premium', params: { plan: 'combo_monthly' } } as any)}
              />
              <Button
                title="₹299 Lifetime Access"
                variant="secondary"
                size="sm"
                onPress={() => router.push({ pathname: '/premium', params: { plan: 'lifetime' } } as any)}
              />
            </View>
          </Card>
        )}

        {/* Section 3: Navigation Switcher between Question Review & Topic Analytics */}
        {topicStats.length > 0 && (
          <View style={[styles.viewModeTabsContainer, { backgroundColor: colors.surface2 }]}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setResultViewMode('solutions')}
              style={[
                styles.viewModeTab,
                resultViewMode === 'solutions' && [
                  styles.viewModeTabActive,
                  { backgroundColor: colors.surface },
                ],
              ]}
            >
              <BookOpen
                size={16}
                color={resultViewMode === 'solutions' ? colors.text : colors.muted}
              />
              <Text
                style={[
                  styles.viewModeTabText,
                  { color: resultViewMode === 'solutions' ? colors.text : colors.muted },
                ]}
              >
                Question Review ({questionsWithStatus.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setResultViewMode('topics')}
              style={[
                styles.viewModeTab,
                resultViewMode === 'topics' && [
                  styles.viewModeTabActive,
                  { backgroundColor: colors.surface },
                ],
              ]}
            >
              <BarChart2
                size={16}
                color={resultViewMode === 'topics' ? colors.text : colors.muted}
              />
              <Text
                style={[
                  styles.viewModeTabText,
                  { color: resultViewMode === 'topics' ? colors.text : colors.muted },
                ]}
              >
                Topic Analytics ({topicStats.length})
              </Text>
              {weakTopics.length > 0 && (
                <View style={[styles.weakCountBadge, { backgroundColor: colors.danger + '20' }]}>
                  <Text style={[styles.weakCountBadgeText, { color: colors.danger }]}>
                    {weakTopics.length} weak
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* View Mode: SOLUTIONS */}
        {resultViewMode === 'solutions' ? (
          <View style={styles.sectionWrap}>
            {/* Compact Weak Topics Banner if applicable */}
            {weakTopics.length > 0 && (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setResultViewMode('topics')}
                style={[
                  styles.weakTopicSummaryBanner,
                  {
                    backgroundColor: colors.surface2,
                    borderColor: colors.danger + '35',
                  },
                ]}
              >
                <View style={styles.bannerLeft}>
                  <Target size={16} color={colors.danger} />
                  <Text style={[styles.bannerText, { color: colors.text }]}>
                    <Text style={{ fontWeight: '700', color: colors.danger }}>
                      {weakTopics.length} weak {weakTopics.length === 1 ? 'topic' : 'topics'}
                    </Text>{' '}
                    identified under 50% accuracy.
                  </Text>
                </View>
                <View style={styles.bannerRight}>
                  <Text style={[styles.bannerActionText, { color: colors.text }]}>
                    View Breakdown
                  </Text>
                  <ArrowRight size={13} color={colors.text} />
                </View>
              </TouchableOpacity>
            )}

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <View style={{ flex: 1, minWidth: 200 }}>
                <Text
                  style={[
                    styles.sectionHeading,
                    {
                      color: colors.text,
                      fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
                    },
                  ]}
                >
                  Review Solutions & Explanations
                </Text>
                <Text style={[styles.sectionSub, { color: colors.muted }]}>
                  Study the official derivations and use "Ask AI" to resolve doubts on difficult questions.
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setReviewLang((prev) => (prev === 'english' ? 'hindi' : 'english'))}
                activeOpacity={0.75}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: radii.button,
                  borderWidth: 1,
                  borderColor: colors.line,
                  backgroundColor: colors.surface,
                }}
              >
                <Globe size={14} color={colors.accent} />
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.text }}>
                  {reviewLang === 'english' ? 'English · हिंदी में देखें' : 'हिंदी · View in English'}
                </Text>
              </TouchableOpacity>
            </View>

          {isLegacyPaperMismatch ? (
            <Card style={{ marginTop: 14, padding: 16 }}>
              <Text style={{ fontSize: 13.5, color: colors.text, fontWeight: '600', marginBottom: 4 }}>
                Attempt from earlier paper version
              </Text>
              <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 19 }}>
                This attempt was completed before the mock test was upgraded to the 167-topic question bank. Your score, marks, and accuracy above are preserved — click "Retake Mock Test" to try the updated paper.
              </Text>
            </Card>
          ) : (
            <>
          {/* Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterChipsScroll}
          >
            <Chip
              label="All"
              count={questionsWithStatus.length}
              active={activeReviewFilter === 'all'}
              onPress={() => setActiveReviewFilter('all')}
            />
            <Chip
              label="Correct"
              count={correctCount}
              active={activeReviewFilter === 'correct'}
              onPress={() => setActiveReviewFilter('correct')}
            />
            <Chip
              label="Wrong"
              count={incorrectCount}
              active={activeReviewFilter === 'wrong'}
              onPress={() => setActiveReviewFilter('wrong')}
            />
            <Chip
              label="Unattempted"
              count={unattemptedCount}
              active={activeReviewFilter === 'unattempted'}
              onPress={() => setActiveReviewFilter('unattempted')}
            />
            <Chip
              label="Bookmarked"
              count={bookmarkedSet.size}
              active={activeReviewFilter === 'bookmarked'}
              onPress={() => setActiveReviewFilter('bookmarked')}
            />
          </ScrollView>

          {/* Questions Review Cards List */}
          <View style={styles.questionsReviewList}>
            {filteredQuestions.map((q) => {
              const exp =
                typeof q.explanation === 'string'
                  ? q.explanation
                  : (reviewLang === 'hindi'
                      ? q.explanation?.hindi || q.explanation?.english
                      : q.explanation?.english || q.explanation?.hindi) ||
                    'Official answer key derivation and rationale.';
              const displayQuestion =
                reviewLang === 'hindi' && q.questionTextHindi ? q.questionTextHindi : q.questionText;
              const displayOptions =
                reviewLang === 'hindi' && q.optionsHindi && q.optionsHindi.length > 0
                  ? q.optionsHindi
                  : q.options;

              return (
                <Card key={q.id} style={styles.reviewQuestionCard}>
                  {/* Question Header */}
                  <View style={[styles.reviewHeader, { borderBottomColor: colors.line }]}>
                    <View style={styles.reviewHeaderLeft}>
                      <View style={[styles.reviewNumBadge, { backgroundColor: colors.surface2 }]}>
                        <Text style={[styles.reviewNumText, { color: colors.text }]}>
                          Q{q.globalIndex}
                        </Text>
                      </View>

                      {q.isCorrect ? (
                        <Pill
                          label="Correct"
                          variant="free"
                          icon={<CheckCircle2 size={12} color={colors.success} />}
                        />
                      ) : q.isWrong ? (
                        <Pill
                          label="Incorrect"
                          variant="danger"
                          icon={<XCircle size={12} color={colors.danger} />}
                        />
                      ) : (
                        <Pill label="Unattempted" variant="neutral" />
                      )}

                      {(() => {
                        const topicName = resolveQuestionTopic(q, q.sectionId, paper?.title);
                        return topicName ? (
                          <Text
                            style={[styles.reviewTopic, { color: colors.muted }]}
                            numberOfLines={1}
                          >
                            {topicName}
                          </Text>
                        ) : null;
                      })()}
                    </View>

                    <View style={styles.reviewHeaderRight}>
                      <TouchableOpacity
                        style={[
                          styles.reviewActionBtn,
                          {
                            backgroundColor: bookmarkedSet.has(q.id)
                              ? colors.accent
                              : colors.surface2,
                            borderColor: colors.line,
                          },
                        ]}
                        onPress={() => handleToggleBookmark(q)}
                        accessibilityLabel="Bookmark this question"
                      >
                        <Bookmark
                          size={14}
                          color={bookmarkedSet.has(q.id) ? colors.accentText : colors.muted}
                          fill={bookmarkedSet.has(q.id) ? colors.accentText : 'none'}
                        />
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.reviewActionBtn,
                          { backgroundColor: colors.surface2, borderColor: colors.line },
                        ]}
                        onPress={() => handleAskAI(q)}
                        accessibilityLabel="Ask AI about this question"
                      >
                        <MessageSquare size={14} color={colors.text} />
                        <Text style={[styles.askAIText, { color: colors.text }]}>
                          Ask AI
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.reviewActionBtn,
                          { backgroundColor: colors.surface2, borderColor: colors.line },
                        ]}
                        onPress={() =>
                          setReportTarget({
                            questionId: q.id,
                            questionNumber: q.globalIndex,
                            questionText: cleanHtml(displayQuestion),
                            testId: testId || String(params.filename || result?.testId || 'unknown'),
                            testTitle: result?.testTitle || paper?.title || String(params.title || ''),
                            filename: params.filename ? String(params.filename) : undefined,
                          })
                        }
                        accessibilityLabel="Report this question"
                      >
                        <AlertTriangle size={14} color={colors.muted} />
                        <Text style={[styles.askAIText, { color: colors.muted }]}>
                          Report
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Question Text */}
                  <View style={{ marginBottom: 12 }}>
                    <FormattedQuestionText text={cleanHtml(displayQuestion)} compact />
                  </View>

                  {/* Options */}
                  <View style={styles.reviewOptionsList}>
                    {displayOptions.map((opt, optIdx) => {
                      const letter = String.fromCharCode(65 + optIdx);
                      const isCorrect = optIdx === q.correctAnswerIndex;
                      const isUserChoice = optIdx === q.selectedOption;

                      let optBg: string = colors.surface;
                      let optBorder: string = colors.line;
                      let textCol: string = colors.muted;

                      if (isCorrect) {
                        optBg = colors.successBg;
                        optBorder = colors.success;
                        textCol = colors.text;
                      } else if (isUserChoice) {
                        optBg = colors.dangerBg;
                        optBorder = colors.danger;
                        textCol = colors.danger;
                      }

                      return (
                        <View
                          key={optIdx}
                          style={[
                            styles.reviewOptionRow,
                            {
                              backgroundColor: optBg,
                              borderColor: optBorder,
                              borderRadius: radii.button,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.reviewOptionLetterBadge,
                              {
                                backgroundColor: isCorrect
                                  ? colors.success
                                  : isUserChoice
                                  ? colors.danger
                                  : colors.surface2,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.reviewOptionLetterText,
                                {
                                  color:
                                    isCorrect || isUserChoice
                                      ? colors.white
                                      : colors.text,
                                },
                              ]}
                            >
                              {letter}
                            </Text>
                          </View>

                          <Text style={[styles.reviewOptionText, { color: textCol }]}>
                            {cleanHtml(opt)}
                          </Text>

                          {isCorrect && (
                            <CheckCircle2 size={16} color={colors.success} />
                          )}
                          {isUserChoice && !isCorrect && (
                            <XCircle size={16} color={colors.danger} />
                          )}
                        </View>
                      );
                    })}
                  </View>

                  {/* Official Solution & Explanation Box */}
                  <View
                    style={[
                      styles.reviewExplanationBox,
                      {
                        backgroundColor: colors.surface2,
                        borderColor: colors.line,
                        borderRadius: radii.button,
                      },
                    ]}
                  >
                    <View style={styles.reviewExplanationHeader}>
                      <CheckCircle2 size={15} color={colors.success} />
                      <Text
                        style={[styles.reviewExplanationTitle, { color: colors.text }]}
                      >
                        Official Answer & Explanation
                      </Text>
                    </View>
                    <Text
                      style={[styles.reviewExplanationBody, { color: colors.text }]}
                    >
                      {cleanHtml(exp)}
                    </Text>
                  </View>
                </Card>
              );
            })}
          </View>
            </>
          )}
        </View>
        ) : (
          /* View Mode: TOPICS */
          <View style={styles.sectionWrap}>
            <View style={styles.topicsTabHeader}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.sectionHeading,
                    {
                      color: colors.text,
                      fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
                    },
                  ]}
                >
                  Topic Performance Breakdown
                </Text>
                <Text style={[styles.sectionSub, { color: colors.muted }]}>
                  Topics below 50% accuracy are highlighted in red. Focus your revision on these areas.
                </Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setResultViewMode('solutions')}
                style={[
                  styles.backToReviewBtn,
                  {
                    backgroundColor: colors.surface2,
                    borderColor: colors.line,
                  },
                ]}
              >
                <ArrowLeft size={13} color={colors.text} />
                <Text style={[styles.backToReviewBtnText, { color: colors.text }]}>
                  Review Questions
                </Text>
              </TouchableOpacity>
            </View>

            {/* Quick Summary Cards */}
            <View style={styles.topicOverviewCardsRow}>
              <View
                style={[
                  styles.topicStatSummaryCard,
                  { backgroundColor: colors.surface2, borderColor: colors.line },
                ]}
              >
                <Text style={[styles.topicStatSummaryVal, { color: colors.text }]}>
                  {topicStats.length}
                </Text>
                <Text style={[styles.topicStatSummaryLbl, { color: colors.muted }]}>
                  Topics Tested
                </Text>
              </View>

              <View
                style={[
                  styles.topicStatSummaryCard,
                  {
                    backgroundColor:
                      weakTopics.length > 0 ? colors.danger + '12' : colors.surface2,
                    borderColor:
                      weakTopics.length > 0 ? colors.danger + '40' : colors.line,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.topicStatSummaryVal,
                    { color: weakTopics.length > 0 ? colors.danger : colors.text },
                  ]}
                >
                  {weakTopics.length}
                </Text>
                <Text
                  style={[
                    styles.topicStatSummaryLbl,
                    { color: weakTopics.length > 0 ? colors.danger : colors.muted },
                  ]}
                >
                  Weak (&lt;50%)
                </Text>
              </View>

              <View
                style={[
                  styles.topicStatSummaryCard,
                  {
                    backgroundColor: colors.success + '12',
                    borderColor: colors.success + '40',
                  },
                ]}
              >
                <Text style={[styles.topicStatSummaryVal, { color: colors.success }]}>
                  {strongTopics.length}
                </Text>
                <Text style={[styles.topicStatSummaryLbl, { color: colors.success }]}>
                  Strong (≥50%)
                </Text>
              </View>
            </View>

            <Card noPadding style={{ marginTop: 4 }}>
              {topicStats.map((item, idx) => (
                <View key={idx} style={{ paddingHorizontal: 16 }}>
                  <TopicBar
                    topic={item.topic}
                    accuracy={item.accuracy}
                    attempted={item.total}
                    correct={item.correct}
                    onDrill={() =>
                      router.push({
                        pathname: '/practice',
                        params: { topic: item.topic },
                      } as any)
                    }
                    drillLabel="Practice Drill"
                  />
                </View>
              ))}
            </Card>
          </View>
        )}

        {/* Section 5: Offer Card for Non-Buyers */}
        {!isSubscribed && canInitiateCheckout() && (
          <OfferCard
            cardHeading="Keep going with the full series"
            seriesName={
              examMode === 'pgt'
                ? 'DSSSB PGT Complete Series 2026'
                : examMode === 'tgt'
                ? 'DSSSB TGT Complete Series 2026'
                : 'UPSC & UP Principal Complete Mock Test Series'
            }
            description="Unlock unlimited full-length CBT mock exams, all previous year solved papers, and in-depth rank analytics."
            originalPrice={examMode === 'pgt' || examMode === 'tgt' ? 999 : 299}
            currentPrice={examMode === 'pgt' || examMode === 'tgt' ? 199 : 79}
            planId={
              examMode === 'pgt'
                ? 'pgt-series'
                : examMode === 'tgt'
                ? 'tgt-series'
                : 'mocks_monthly'
            }
            features={[
              'All official solved previous year papers',
              'Full-length timed CBT mock tests with rank prediction',
              'Step-by-step explanations for all questions',
              'Topic-wise weakness & accuracy analytics',
              'Unlimited retakes throughout the 2026 examination cycle',
            ]}
          />
        )}
      </ScrollView>

      {/* Post-Test Subscription Popup Modal */}
      <Modal
        visible={showSubModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSubModal(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.62)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20,
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 420,
              backgroundColor: colors.surface,
              borderRadius: 18,
              padding: 22,
              borderWidth: 1.5,
              borderColor: colors.accent,
            }}
          >
            <TouchableOpacity
              onPress={() => setShowSubModal(false)}
              style={{
                position: 'absolute',
                top: 14,
                right: 14,
                padding: 6,
                borderRadius: 20,
                backgroundColor: colors.surface2,
              }}
              accessibilityLabel="Close subscription popup"
            >
              <X size={18} color={colors.muted} />
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Sparkles size={20} color={colors.accent} />
              <Text style={{ fontSize: 12, fontWeight: '800', color: colors.accent, letterSpacing: 0.6 }}>
                LIMITED OFFER • EXAM PREP UNLOCK
              </Text>
            </View>

            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 8 }}>
              Unlock 1,000+ Mock Tests & Daily Notes
            </Text>

            <Text style={{ fontSize: 13.5, color: colors.muted, lineHeight: 20, marginBottom: 14 }}>
              Great job completing the test! Subscribe at a minimal fee to unlock full-length UPESSC / Principal / TGT / PGT mocks, topic-wise tests, and daily revision notes.
            </Text>

            <View style={{ gap: 8, marginBottom: 18 }}>
              {[
                '1,000+ Full-Length & Topic-Wise Bilingual Mock Tests',
                'Daily Exam Notes, Current Affairs & High-Priority PDFs',
                'Detailed Solutions, Rank Analytics & Unlimited Retakes',
                'Minimal Plans: ₹49/mo (Mocks) • ₹99/mo (Notes + Mocks) • ₹299 Lifetime',
              ].map((feat, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <Check size={16} color={colors.success} style={{ marginTop: 2 }} />
                  <Text style={{ fontSize: 13, color: colors.text, flex: 1, lineHeight: 18 }}>
                    {feat}
                  </Text>
                </View>
              ))}
            </View>

            {canInitiateCheckout() ? (
              <Button
                title="Subscribe Now — Starting ₹49/mo"
                variant="primary"
                size="lg"
                onPress={() => {
                  setShowSubModal(false);
                  router.push({ pathname: '/premium', params: { plan: 'combo_monthly' } } as any);
                }}
                style={{ marginBottom: 10 }}
              />
            ) : (
              <Button
                title="Open My Books"
                variant="secondary"
                size="lg"
                onPress={() => {
                  setShowSubModal(false);
                  router.push('/books/order' as any);
                }}
                style={{ marginBottom: 10 }}
              />
            )}

            <TouchableOpacity
              onPress={() => setShowSubModal(false)}
              style={{ alignItems: 'center', paddingVertical: 8 }}
            >
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted }}>
                Review My Answers First
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ReportQuestionModal
        visible={!!reportTarget}
        target={reportTarget}
        onClose={() => setReportTarget(null)}
      />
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
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 16,
    alignSelf: 'flex-start',
  },
  backLinkText: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  scoreCard: {
    marginBottom: 20,
    padding: 24,
  },
  scoreSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    flexWrap: 'wrap',
  },
  scoreTextColumn: {
    flex: 1,
    minWidth: 240,
  },
  badgeRow: {
    marginBottom: 8,
  },
  tierHeadline: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  tierSubtext: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 14,
  },
  metricChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  metricChipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 18,
    borderTopWidth: 1,
    marginTop: 20,
  },
  statCell: {
    alignItems: 'center',
    flex: 1,
  },
  statVal: {
    fontSize: 22,
    fontWeight: '800',
  },
  statLbl: {
    fontSize: 12,
    marginTop: 2,
  },
  primaryActionRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 32,
    flexWrap: 'wrap',
  },
  sectionWrap: {
    marginBottom: 32,
  },
  sectionHeading: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  sectionSub: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  filterChipsScroll: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 14,
  },
  questionsReviewList: {
    gap: 16,
  },
  reviewQuestionCard: {
    padding: 20,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    marginBottom: 14,
  },
  reviewHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  reviewNumBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  reviewNumText: {
    fontSize: 12,
    fontWeight: '700',
  },
  reviewTopic: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  reviewHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reviewActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  askAIText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  reviewQuestionText: {
    fontSize: 16.5,
    fontWeight: '600',
    lineHeight: 24,
    marginBottom: 16,
  },
  reviewOptionsList: {
    gap: 8,
    marginBottom: 16,
  },
  reviewOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    gap: 10,
  },
  reviewOptionLetterBadge: {
    width: 24,
    height: 24,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewOptionLetterText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  reviewOptionText: {
    fontSize: 13.5,
    lineHeight: 19,
    flex: 1,
  },
  reviewExplanationBox: {
    padding: 14,
    borderWidth: 1,
  },
  reviewExplanationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  reviewExplanationTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  reviewExplanationBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  viewModeTabsContainer: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 4,
    marginTop: 20,
    marginBottom: 16,
    gap: 6,
  },
  viewModeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 7,
  },
  viewModeTabActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  viewModeTabText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  weakCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
    marginLeft: 2,
  },
  weakCountBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  weakTopicSummaryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 16,
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  bannerText: {
    fontSize: 12.5,
    fontWeight: '500',
    flex: 1,
  },
  bannerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bannerActionText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  topicOverviewCardsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  topicStatSummaryCard: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  topicStatSummaryVal: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 2,
  },
  topicStatSummaryLbl: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
  },
  topicsTabHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 12,
  },
  backToReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
  },
  backToReviewBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
