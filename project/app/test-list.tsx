import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Platform,
  Linking,
  Alert,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Search,
  Filter,
  ArrowLeft,
  Lock,
  Play,
  RotateCcw,
  CheckCircle,
  Folder,
  ChevronRight,
} from 'lucide-react-native';
import { useLanguage } from '@/context/language-context';
import { useAuth } from '@/context/auth-context';
import { useSub } from '@/context/subscription-context';
import { useExam, EXAMS, ExamTarget } from '@/context/exam-context';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { SSCCGLService } from '@/services/ssc-cgl-service';
import PaperService, { INITIAL_PAPERS_CATALOG, ServerPaper } from '@/services/paper-service';
import { TestProgressService } from '@/services/test-progress-service';
import { extractTopicNameFromTitle, isTopicAllowedForExam } from '@/utils/up-principal-filter';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Chip from '@/components/chalkboard/Chip';
import Pill from '@/components/chalkboard/Pill';
import Button from '@/components/chalkboard/Button';
import TestRow from '@/components/chalkboard/TestRow';
import SeriesCard from '@/components/chalkboard/SeriesCard';
import OfferCard from '@/components/chalkboard/OfferCard';

export default function TestListScreen({ isTab = false }: { isTab?: boolean }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const { isSubscribed } = useSub();
  const { examMode, setExamMode, examInfo, formatTestTitle } = useExam();
  const { colors, typography, radii } = useChalkboardTheme();
  const params = useLocalSearchParams<{ q?: string; category?: string; examId?: string }>();

  const [loading, setLoading] = useState(true);
  const [papers, setPapers] = useState<ServerPaper[]>([]);
  const [completedAttempts, setCompletedAttempts] = useState<Map<string, any>>(new Map());
  const [activeAttempts, setActiveAttempts] = useState<Map<string, any>>(new Map());

  const [searchQuery, setSearchQuery] = useState(params.q || '');
  const [selectedType, setSelectedType] = useState<'all' | 'full' | 'pyq' | 'topic'>(
    (params.category as any) || 'all'
  );
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [selectedTopicName, setSelectedTopicName] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(50);

  useEffect(() => {
    setVisibleLimit(50);
  }, [selectedType, examMode, searchQuery, selectedSeriesId, selectedTopicName]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    setSelectedSeriesId(null);
    setSelectedTopicName(null);
    setSearchQuery(params.q || '');
    setSelectedType(params.category === 'topic' || params.category === 'pyq' || params.category === 'full' ? params.category : 'all');
  }, [examMode, params.q, params.category]);

  // Sync examMode if examId param passed in URL
  useEffect(() => {
    if (params.examId) {
      const target = params.examId.toLowerCase();
      if (
        (target === 'upsc' || target === 'uppsc' || target === 'tgt' || target === 'pgt' || target === 'all') &&
        target !== examMode
      ) {
        setExamMode(target as ExamTarget);
      }
    }
  }, [params.examId]);

  // Sync category param if passed in URL
  useEffect(() => {
    if (params.category && ['all', 'full', 'pyq', 'topic'].includes(params.category)) {
      setSelectedType(params.category as any);
      if (params.category !== 'topic') {
        setSelectedTopicName(null);
      }
    }
  }, [params.category]);

  // Load test catalog & progress
  useEffect(() => {
    let isCancelled = false;

    const loadData = async () => {
      try {
        setLoading(true);

        let list: ServerPaper[] = [];
        try {
          list = await SSCCGLService.fetchPapersList();
        } catch {
          list = INITIAL_PAPERS_CATALOG || [];
        }
        if (!list || list.length === 0) {
          list = INITIAL_PAPERS_CATALOG || [];
        }

        const history = await TestProgressService.getTestHistory();
        const inProgress = await TestProgressService.getSavedTests();

        const historyMap = new Map<string, any>();
        history.forEach((h) => {
          if (h.testId) historyMap.set(h.testId, h);
          if (h.filename) historyMap.set(h.filename, h);
        });

        const activeMap = new Map<string, any>();
        inProgress.forEach((p) => {
          if (p.testId) activeMap.set(p.testId, p);
          if (p.filename) activeMap.set(p.filename, p);
        });

        if (!isCancelled) {
          setPapers(list);
          setCompletedAttempts(historyMap);
          setActiveAttempts(activeMap);
        }
      } catch (err) {
        console.error('Failed to load papers catalog:', err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    loadData();

    return () => {
      isCancelled = true;
    };
  }, [examMode]);

  // Filter papers matching selected exam
  const examPapers = useMemo(() => {
    return papers.filter((p) => {
      if (examMode === 'tgt') {
        return p.series === 'tgt' || p.filename?.includes('tgt');
      }
      if (examMode === 'pgt') {
        return p.series === 'pgt' || p.filename?.includes('pgt');
      }
      if (examMode === 'uppsc') {
        const isTopic =
          p.filename?.includes('topic_wise') ||
          p.id?.includes('topic_wise') ||
          p.subject === 'Topic Wise';
        if (isTopic) {
          return isTopicAllowedForExam(p.title, 'uppsc');
        }
        return (
          p.series === 'uppsc' ||
          p.filename?.includes('uppsc') ||
          p.title?.toLowerCase().includes('up principal') ||
          p.title?.toLowerCase().includes('up headmaster') ||
          p.title?.toLowerCase().includes('upessc')
        );
      }
      if (examMode === 'upsc') {
        return (
          p.series === 'upsc' ||
          p.filename?.includes('topic_wise') ||
          p.id?.includes('topic_wise') ||
          (!p.series &&
            (p.filename?.includes('full_mock') ||
              p.filename?.includes('SSC_CGL') ||
              p.filename?.includes('topic_wise')))
        );
      }
      return true; // all
    });
  }, [papers, examMode]);

  // Series Cards for this exam
  const seriesList = useMemo(() => {
    if (examMode === 'tgt') {
      const subjects = ['Mathematics', 'Science', 'Social Studies', 'English', 'Hindi', 'Special Education'];
      return subjects.map((sub) => {
        const subCount = examPapers.filter(
          (p) => p.subject?.toLowerCase() === sub.toLowerCase()
        ).length;
        return {
          id: `tgt-${sub.toLowerCase().replace(/\s+/g, '-')}`,
          title: `DSSSB TGT ${sub} Official Papers`,
          description: `Official previous year question papers and full CBT mocks for DSSSB TGT ${sub}.`,
          testCount: subCount || 10,
          isOwned: isSubscribed,
          price: 199,
          originalPrice: 999,
        };
      });
    }

    if (examMode === 'pgt') {
      const subjects = ['Physics', 'Chemistry', 'Biology', 'Mathematics', 'Commerce', 'History', 'Hindi'];
      return subjects.map((sub) => {
        const subCount = examPapers.filter(
          (p) => p.subject?.toLowerCase() === sub.toLowerCase()
        ).length;
        return {
          id: `pgt-${sub.toLowerCase().replace(/\s+/g, '-')}`,
          title: `DSSSB PGT ${sub} Official Papers`,
          description: `Complete solved question papers with bilingual step-by-step explanations for PGT ${sub}.`,
          testCount: subCount || 8,
          isOwned: isSubscribed,
          price: 199,
          originalPrice: 999,
        };
      });
    }

    const info = EXAMS[examMode] || EXAMS.upsc;
    return [
      {
        id: `${examMode}-main-series`,
        title: `${info.shortName} Complete Test Series 2026`,
        description: info.tagline,
        testCount: examPapers.length || 20,
        isOwned: isSubscribed,
        price: 49,
        originalPrice: 299,
      },
    ];
  }, [examMode, examPapers, isSubscribed]);

  const extractTopicName = useCallback((paper: ServerPaper): string => {
    return extractTopicNameFromTitle(paper.title || '');
  }, []);

  const topicGroups = useMemo(() => {
    const topicPapers = papers.filter(
      (p) =>
        (p.filename?.includes('topic_wise') ||
          p.id?.includes('topic_wise') ||
          p.subject === 'Topic Wise') &&
        isTopicAllowedForExam(p.title, examMode)
    );
    const map = new Map<string, ServerPaper[]>();
    topicPapers.forEach((p) => {
      const name = extractTopicName(p);
      const existing = map.get(name) || [];
      existing.push(p);
      map.set(name, existing);
    });

    const q = searchQuery.trim().toLowerCase();
    return Array.from(map.entries())
      .filter(([name]) => !q || name.toLowerCase().includes(q))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, tests]) => {
        const completedCount = tests.filter(
          (t) =>
            completedAttempts.has(t.id) ||
            completedAttempts.has(t.testId || '') ||
            completedAttempts.has(t.filename)
        ).length;
        const totalQuestions = tests.reduce((sum, t) => sum + (t.totalQuestions || 20), 0);
        return { name, tests, completedCount, totalQuestions };
      });
  }, [papers, examMode, extractTopicName, searchQuery, completedAttempts]);

  // Current filtered tests in active series
  const filteredTests = useMemo(() => {
    let pool = examPapers;

    if (selectedType === 'topic') {
      // Topic-wise tests pull from all allowed topic-wise practice sets for current examMode
      pool = papers.filter(
        (p) =>
          (p.filename?.includes('topic_wise') ||
            p.id?.includes('topic_wise') ||
            p.subject === 'Topic Wise') &&
          isTopicAllowedForExam(p.title, examMode)
      );
      if (selectedTopicName) {
        pool = pool.filter((p) => extractTopicName(p) === selectedTopicName);
      }
    } else {
      if (selectedSeriesId && selectedSeriesId.startsWith('tgt-')) {
        const subSlug = selectedSeriesId.replace('tgt-', '').replace(/-/g, ' ');
        const subFiltered = pool.filter((p) =>
          (p.subject || '').toLowerCase().includes(subSlug.toLowerCase())
        );
        if (subFiltered.length > 0) pool = subFiltered;
      } else if (selectedSeriesId && selectedSeriesId.startsWith('pgt-')) {
        const subSlug = selectedSeriesId.replace('pgt-', '').replace(/-/g, ' ');
        const subFiltered = pool.filter((p) =>
          (p.subject || '').toLowerCase().includes(subSlug.toLowerCase())
        );
        if (subFiltered.length > 0) pool = subFiltered;
      }

      if (selectedType === 'full') {
        pool = pool.filter(
          (p) =>
            !p.filename?.includes('topic_wise') &&
            !p.id?.includes('topic_wise') &&
            !p.isPYQ &&
            !p.filename?.includes('tgt_pgt')
        );
      } else if (selectedType === 'pyq') {
        pool = pool.filter((p) => p.isPYQ || p.filename?.includes('tgt_pgt'));
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      pool = pool.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.subject && p.subject.toLowerCase().includes(q))
      );
    }

    return pool;
  }, [papers, examMode, examPapers, selectedSeriesId, selectedType, selectedTopicName, extractTopicName, searchQuery]);

  const showSeries = !selectedSeriesId && seriesList.length > 1 &&
    (Platform.OS !== 'web' || (!searchQuery.trim() && selectedType === 'all'));

  // Start / Resume / Review test
  const handleStartTest = (paper: ServerPaper) => {
    const hasActive =
      activeAttempts.has(paper.id) ||
      activeAttempts.has(paper.testId || '') ||
      activeAttempts.has(paper.filename);

    if (hasActive) {
      router.push({
        pathname: '/mock-test',
        params: {
          ...(Platform.OS === 'web' ? { resume: 'true' } : {}),
          testId: paper.testId || paper.id,
          filename: paper.filename,
        },
      } as any);
    } else {
      router.push({
        pathname: '/test-instructions',
        params: {
          testId: paper.testId || paper.id,
          filename: paper.filename,
        },
      } as any);
    }
  };

  const handleReviewTest = (paper: ServerPaper) => {
    const attempt =
      completedAttempts.get(paper.id) ||
      completedAttempts.get(paper.testId || '') ||
      completedAttempts.get(paper.filename);

    if (attempt) {
      router.push({
        pathname: '/test-result',
        params: {
          attemptId: attempt.attemptId || attempt.id,
          testId: paper.testId || paper.id,
          filename: paper.filename,
        },
      } as any);
    }
  };

  const handleScrollToOffer = () => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const el = document.getElementById('tests-offer-card');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
  };

  const handleOpenPdf = async (paper: ServerPaper) => {
    try {
      const url = await PaperService.fetchProtectedMockPdfUrl(paper.filename);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        await Linking.openURL(url);
      }
    } catch (err: any) {
      const msg = err?.message || 'Unable to download PDF';
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(msg);
      } else {
        Alert.alert('PDF Access', msg);
      }
    }
  };

  const activeExamInfo = EXAMS[examMode] || EXAMS.upsc;
  const activePrice = examMode === 'pgt' || examMode === 'tgt' ? 199 : 79;
  const activeOriginal = examMode === 'pgt' || examMode === 'tgt' ? 999 : 299;

  if (loading) {
    return (
      <View style={[styles.centerLoading, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={[styles.loadingText, { color: colors.muted }]}>
          Loading {activeExamInfo.shortName} series and tests...
        </Text>
      </View>
    );
  }

  return (
    <AppShell maxWidth={Platform.OS === 'web' ? 1060 : 840}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerBlock}>
          {selectedSeriesId ? (
            <TouchableOpacity
              style={styles.backSeriesBtn}
              onPress={() => setSelectedSeriesId(null)}
            >
              <ArrowLeft size={14} color={colors.muted} />
              <Text style={[styles.backSeriesText, { color: colors.muted }]}>
                All {activeExamInfo.shortName} Series
              </Text>
            </TouchableOpacity>
          ) : null}

          <Text
            style={[
              styles.screenTitle,
              {
                color: colors.text,
                fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
              },
            ]}
          >
            {Platform.OS === 'web' && !selectedSeriesId
              ? (examMode === 'all' ? t('Test library','टेस्ट संग्रह') : activeExamInfo.shortName + t(' tests',' टेस्ट'))
              : selectedSeriesId
              ? seriesList.find((s) => s.id === selectedSeriesId)?.title || 'Series Tests'
              : `${activeExamInfo.shortName} Test Series`}
          </Text>

          <Text style={[styles.screenSubtitle, { color: colors.muted }]}>
            {Platform.OS === 'web' ? (showSeries
              ? t('Choose a subject to see its papers.', 'पेपर देखने के लिए विषय चुनें।')
              : t('Find a paper, resume a test or review an attempt.', 'पेपर खोजें, टेस्ट जारी रखें या अपने उत्तर देखें।'))
              : selectedSeriesId
              ? isSubscribed
                ? 'Complete timed mock examinations and previous year solved papers. Full access unlocked.'
                : 'Complete timed mock examinations and previous year solved papers. Free samples are available below.'
              : 'Choose a subject series to browse official previous year papers and full-length CBT mocks.'}
          </Text>
        </View>

        {/* 1. SERIES LIST (When no specific subject is selected in multi-subject exams) */}
        {showSeries ? (
          <View style={styles.seriesGrid}>
            {seriesList.map((series) => (
              <SeriesCard
                key={series.id}
                id={series.id}
                title={series.title}
                description={series.description}
                testCount={series.testCount}
                isOwned={series.isOwned}
                price={series.price}
                originalPrice={series.originalPrice}
                onPress={() => setSelectedSeriesId(series.id)}
              />
            ))}
          </View>
        ) : (
          /* 2. TESTS BROWSER IN SELECTED SERIES */
          <View style={styles.testsContainer}>
            {/* Search & Filter Bar */}
            <View style={styles.searchBarRow}>
              <View
                style={[
                  styles.searchField,
                  { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.button },
                ]}
              >
                <Search size={16} color={colors.muted} />
                <TextInput
                  style={[styles.searchInput, { color: colors.text }]}
                  accessibilityLabel={t('Search tests','टेस्ट खोजें')}
                  placeholder={t('Search papers by year, shift or topic','वर्ष, शिफ्ट या विषय खोजें')}
                  clearButtonMode="while-editing"
                  placeholderTextColor={colors.muted}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
              </View>
            </View>

            {Platform.OS === 'web' && !!searchQuery.trim() && (
              <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
                <Text accessibilityLiveRegion="polite" style={{color:colors.muted}}>
                  {selectedType === 'topic' && !selectedTopicName ? topicGroups.length : filteredTests.length} {t('results','परिणाम')}
                </Text>
                <Button variant="ghost" size="sm" title={t('Clear search','खोज हटाएँ')} onPress={()=>setSearchQuery('')}/>
              </View>
            )}
            {/* Filter Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterChipsRow}
            >
              <Chip
                label={t('All tests','सभी टेस्ट')}
                count={selectedSeriesId ? filteredTests.length : examPapers.length}
                active={selectedType === 'all'}
                onPress={() => {
                  setSelectedType('all');
                  setSelectedTopicName(null);
                }}
              />
              {(examMode === 'upsc' || examMode === 'uppsc' || examMode === 'all') && (
                <Chip
                  label={t('Full mocks','पूर्ण मॉक')}
                  count={
                    examPapers.filter(
                      (p) =>
                        !p.filename?.includes('topic_wise') &&
                        !p.id?.includes('topic_wise') &&
                        !p.isPYQ &&
                        !p.filename?.includes('tgt_pgt')
                    ).length
                  }
                  active={selectedType === 'full'}
                  onPress={() => {
                    setSelectedType('full');
                    setSelectedTopicName(null);
                  }}
                />
              )}
              {(examMode === 'tgt' || examMode === 'pgt' || examMode === 'all') && (
                <Chip
                  label={t('Solved papers','हल किए पेपर')}
                  count={examPapers.filter((p) => p.isPYQ || p.filename?.includes('tgt_pgt')).length}
                  active={selectedType === 'pyq'}
                  onPress={() => {
                    setSelectedType('pyq');
                    setSelectedTopicName(null);
                  }}
                />
              )}
              <Chip
                label={t('Topic wise','विषयवार')}
                count={topicGroups.length}
                active={selectedType === 'topic'}
                onPress={() => {
                  setSelectedType('topic');
                  setSelectedSeriesId(null);
                  setSelectedTopicName(null);
                }}
              />
            </ScrollView>

            {/* Topic List OR Test Rows List */}
            {selectedType === 'topic' && !selectedTopicName ? (
              <View style={styles.testList}>
                {topicGroups.map((topic) => (
                  <TouchableOpacity
                    key={topic.name}
                    activeOpacity={0.78}
                    onPress={() => {
                      setSelectedTopicName(topic.name);
                      setSearchQuery('');
                    }}
                  >
                    <Card style={styles.topicCard}>
                      <View style={styles.topicCardLeft}>
                        <View style={[styles.topicIconWrap, { backgroundColor: colors.accent + '15' }]}>
                          <Folder size={18} color={colors.accent} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.topicTitle, { color: colors.text }]} numberOfLines={2}>
                            {topic.name}
                          </Text>
                          <Text style={[styles.topicMeta, { color: colors.muted }]}>
                            {topic.tests.length} Practice {topic.tests.length === 1 ? 'Set' : 'Sets'} • {topic.totalQuestions} Questions
                            {topic.completedCount > 0 ? ` • ${topic.completedCount}/${topic.tests.length} Completed` : ''}
                          </Text>
                        </View>
                      </View>
                      <ChevronRight size={18} color={colors.muted} />
                    </Card>
                  </TouchableOpacity>
                ))}

                {topicGroups.length === 0 && (
                  <Card style={styles.emptyCard}>
                    <Text style={[styles.emptyCardTitle, { color: colors.text }]}>
                      No topics found matching your search.
                    </Text>
                    <Text style={[styles.emptyCardSub, { color: colors.muted }]}>
                      Try clearing the search query to see all topics.
                    </Text>
                    <View style={{ marginTop: 14, flexDirection: 'row', justifyContent: 'center' }}>
                      <Button
                        label="Clear Search"
                        variant="primary"
                        size="small"
                        onPress={() => setSearchQuery('')}
                      />
                    </View>
                  </Card>
                )}
              </View>
            ) : (
              <View style={styles.testList}>
                {selectedType === 'topic' && selectedTopicName && (
                  <TouchableOpacity
                    onPress={() => setSelectedTopicName(null)}
                    style={[styles.topicBackBar, { borderColor: colors.line, backgroundColor: colors.surface }]}
                  >
                    <ArrowLeft size={16} color={colors.accent} />
                    <Text style={[styles.topicBackText, { color: colors.accent }]}>
                      All Topics
                    </Text>
                    <Text style={[styles.topicBackTitle, { color: colors.text }]} numberOfLines={1}>
                      / {selectedTopicName} ({filteredTests.length})
                    </Text>
                  </TouchableOpacity>
                )}
                {filteredTests.slice(0, visibleLimit).map((paper, idx) => {
                const isExplicitFree =
                  paper.price === 0 ||
                  (paper as any).isFree === true ||
                  (paper as any).isAlwaysFree === true ||
                  (paper as any).isFreeSample === true;
                const isFreeSample = !isSubscribed && (idx < 2 || isExplicitFree);
                const isLocked = !isSubscribed && !isFreeSample;

                const comp =
                  completedAttempts.get(paper.id) ||
                  completedAttempts.get(paper.testId || '') ||
                  completedAttempts.get(paper.filename);

                const inProg =
                  activeAttempts.get(paper.id) ||
                  activeAttempts.get(paper.testId || '') ||
                  activeAttempts.get(paper.filename);

                const status = Platform.OS === 'web' && inProg ? 'in-progress' : comp ? 'completed' : inProg ? 'in-progress' : 'not-started';
                const score = comp ? Math.round(comp.accuracy || 0) : undefined;
                const displayTitle = formatTestTitle ? formatTestTitle(paper.title, paper.filename) : paper.title;

                const isTopic =
                  paper.filename?.includes('topic_wise') ||
                  paper.id?.includes('topic_wise') ||
                  paper.subject === 'Topic Wise';

                const questionCount =
                  paper.totalQuestions ||
                  (isTopic ? 20 : examMode === 'pgt' ? 300 : examMode === 'tgt' ? 200 : 120);

                let durationMinutes = 120;
                if (isTopic) {
                  durationMinutes = 20;
                } else if (paper.duration) {
                  durationMinutes = paper.duration > 300 ? Math.round(paper.duration / 60) : paper.duration;
                } else if (examMode === 'pgt') {
                  durationMinutes = 180;
                }

                let marks = 200;
                if (isTopic) {
                  marks = paper.totalMarks || (questionCount * 2);
                } else if (paper.totalMarks) {
                  marks = paper.totalMarks;
                } else if (examMode === 'pgt' || examMode === 'upsc' || examMode === 'uppsc') {
                  marks = 300;
                }

                return (
                  <TestRow
                    key={paper.id || `test_${idx}`}
                    id={paper.id}
                    title={displayTitle}
                    questionCount={questionCount}
                    marks={marks}
                    durationMinutes={durationMinutes}
                    isFree={isFreeSample}
                    isLocked={isLocked}
                    status={status}
                    score={score}
                    onStart={() => handleStartTest(paper)}
                    onUnlock={handleScrollToOffer}
                    onReview={() => handleReviewTest(paper)}
                    onDownloadPdf={() => handleOpenPdf(paper)}
                  />
                );
              })}

              {filteredTests.length > visibleLimit && (
                <View style={{ alignItems: 'center', marginTop: 16, marginBottom: 16 }}>
                  <Button
                    title={`Load More Tests (${visibleLimit} of ${filteredTests.length})`}
                    variant="secondary"
                    onPress={() => setVisibleLimit((prev) => prev + 50)}
                  />
                </View>
              )}

              {filteredTests.length === 0 && (
                <Card style={styles.emptyCard}>
                  <Text style={[styles.emptyCardTitle, { color: colors.text }]}>
                    No tests found matching your criteria.
                  </Text>
                  <Text style={[styles.emptyCardSub, { color: colors.muted }]}>
                    Try clearing the search query or resetting your active filter.
                  </Text>
                  <View style={{ marginTop: 14, flexDirection: 'row', justifyContent: 'center' }}>
                    <Button
                      label="Reset All Filters"
                      variant="primary"
                      size="small"
                      onPress={() => {
                        setSearchQuery('');
                        setSelectedType('all');
                        setSelectedSeriesId(null);
                        setSelectedTopicName(null);
                      }}
                    />
                  </View>
                </Card>
              )}
              </View>
            )}
          </View>
        )}

        {/* 3. Offer Card sits at the bottom, never above tests */}
        {!isSubscribed && (
          <View id="tests-offer-card" style={{ marginTop: 24 }}>
            <OfferCard
              cardHeading="Get the full series"
              seriesName={`${activeExamInfo.shortName} Complete Test Series 2026`}
              description={activeExamInfo.tagline}
              originalPrice={activeOriginal}
              currentPrice={activePrice}
              planId={
                examMode === 'pgt'
                  ? 'pgt-series'
                  : examMode === 'tgt'
                  ? 'tgt-series'
                  : 'mocks_monthly'
              }
              features={[
                'All official previous year solved papers',
                'Full-length timed CBT mock tests with rank prediction',
                'Step-by-step explanations for all questions',
                'Topic-wise weakness & accuracy analytics',
                'Unlimited retakes throughout the 2026 examination cycle',
              ]}
            />
          </View>
        )}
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
  headerBlock: {
    marginBottom: 20,
  },
  backSeriesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  backSeriesText: {
    fontSize: 13,
    fontWeight: '500',
  },
  screenTitle: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginBottom: 6,
    ...(Platform.OS === 'web' ? { fontSize: 30, lineHeight: 39, letterSpacing: -0.8 } : {}),
  },
  screenSubtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  seriesGrid: {
    gap: 4,
  },
  testsContainer: {
    gap: 16,
  },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchField: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    padding: 0,
    borderWidth: 0,
  },
  filterChipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  testList: {
    gap: Platform.OS === 'web' ? 10 : 6,
  },
  topicCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 12,
  },
  topicCardLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  topicIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 3,
  },
  topicMeta: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  topicBackBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 6,
  },
  topicBackText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  topicBackTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
  },
  emptyCard: {
    padding: 28,
    alignItems: 'center',
    textAlign: 'center',
  },
  emptyCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptyCardSub: {
    fontSize: 13.5,
    textAlign: 'center',
  },
});
