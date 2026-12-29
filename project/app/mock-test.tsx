import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import {
  Clock,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Check,
  Flag,
  Grid,
  Bookmark,
  CheckCircle2,
  Globe,
  RotateCcw,
  Send,
  AlertTriangle,
} from 'lucide-react-native';
import SSCCGLService, {
  ParsedMockTest,
  ParsedQuestion,
  TestAttempt,
  UserAnswer,
  PaperAccessError,
} from '@/services/ssc-cgl-service';
import { TestProgressService, SavedTestState } from '@/services/test-progress-service';
import { addBookmark, buildBookmarkPayload } from '@/services/bookmark-service';
import { formatCleanTestTitle } from '@/utils/topic-resolver';
import { auth } from '@/services/firebaseConfig';
import { useAuth } from '@/context/auth-context';
import { useLanguage } from '@/context/language-context';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import Button from '@/components/chalkboard/Button';
import Modal from '@/components/chalkboard/Modal';
import ReportQuestionModal, { ReportQuestionTarget } from '@/components/chalkboard/ReportQuestionModal';
import FormattedQuestionText from '@/components/chalkboard/FormattedQuestionText';

interface QuestionState {
  answered: boolean;
  marked: boolean;
  selectedOption: number | null;
  timeTaken: number;
  visited?: boolean;
}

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

export default function MockTestScreen() {
  const { user } = useAuth();
  const { testLanguage } = useLanguage();
  const { colors, typography, radii } = useChalkboardTheme();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isNarrow = width < 480;

  const params = useLocalSearchParams();
  const testId = params.testId as string;
  const resume = params.resume === 'true';
  const initialLang = (params.lang as string) || testLanguage;

  const [loading, setLoading] = useState(true);
  const [test, setTest] = useState<ParsedMockTest | null>(null);
  const [language, setLanguage] = useState<'english' | 'hindi'>(initialLang as any);
  const [attempt, setAttempt] = useState<TestAttempt | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [questionStates, setQuestionStates] = useState<Map<string, QuestionState>>(new Map());
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [showQuestionPalette, setShowQuestionPalette] = useState(false);
  const [paletteFilter, setPaletteFilter] = useState<
    'all' | 'answered' | 'unanswered' | 'marked' | 'not-visited'
  >('all');

  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showBackConfirm, setShowBackConfirm] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportQuestionTarget | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastSavedTime, setLastSavedTime] = useState<number | null>(null);
  const [isBookmarked, setIsBookmarked] = useState(false);

  const timerRef = useRef<any>(null);
  const autoSaveRef = useRef<any>(null);

  // 1. Flattened questions list
  const getAllQuestions = useCallback((): ParsedQuestion[] => {
    if (!test) return [];
    return test.sections.flatMap((s) => s.questions);
  }, [test]);

  const questions = getAllQuestions();
  const currentQuestion = questions[currentQuestionIndex];
  const currentState = currentQuestion ? questionStates.get(currentQuestion.id) : undefined;

  // 2. Load test & restore state
  useEffect(() => {
    let isCancelled = false;

    const loadTest = async () => {
      try {
        setLoading(true);
        // Wait for Firebase Auth hydration so scoped localStorage/Firestore progress lookup matches the logged-in user on reload
        await auth.authStateReady?.().catch(() => {});
        let savedState: SavedTestState | null = null;
        if (testId) {
          savedState = await TestProgressService.getTestProgress(testId);
        }
        if (!savedState && params.filename) {
          savedState = await TestProgressService.getTestProgress(params.filename as string);
        }

        const targetFilename = (params.filename as string) || savedState?.filename;
        let paper: ParsedMockTest | null =
          (targetFilename ? SSCCGLService.getPaper(targetFilename) : undefined) ||
          (testId ? SSCCGLService.getPaper(testId) : undefined) ||
          null;

        if (!paper && targetFilename) {
          try {
            paper = await SSCCGLService.fetchPaper(targetFilename);
          } catch (e) {
            if (e instanceof PaperAccessError) {
              Alert.alert('Upgrade Required', e.message);
              router.replace('/premium');
              return;
            }
          }
        }

        if (!paper) {
          try {
            paper = await SSCCGLService.fetchPaperById(testId);
          } catch (e) {
            if (e instanceof PaperAccessError) {
              Alert.alert('Upgrade Required', e.message);
              router.replace('/premium');
              return;
            }
          }
        }

        if (!paper) {
          const papers = await SSCCGLService.fetchPapersList();
          const match = papers.find((p: any) => p.id === testId || p.testId === testId);
          if (match && match.filename) {
            paper = await SSCCGLService.fetchPaper(match.filename);
          }
        }

        if (!paper || !paper.sections || paper.sections.length === 0) {
          Alert.alert('Unable to load test', 'Test questions could not be retrieved.');
          router.back();
          return;
        }

        if (isCancelled) return;
        setTest(paper);

        if (!savedState && paper.id && paper.id !== testId && paper.id !== params.filename) {
          savedState = await TestProgressService.getTestProgress(paper.id);
        }

        // Discard stale saved progress if the paper's question count changed (e.g. expanded from 8 Qs to 30/64 Qs)
        const paperTotalQuestions = paper.sections.reduce((sum, s) => sum + s.questions.length, 0);
        if (savedState && savedState.totalQuestions && savedState.totalQuestions !== paperTotalQuestions) {
          savedState = null;
        }

        // Initialize or restore attempt
        let currentAttempt: TestAttempt;
        if (savedState && savedState.attemptId) {
          const existing = SSCCGLService.getAttempt(savedState.attemptId);
          if (existing) {
            currentAttempt = existing;
          } else {
            currentAttempt = SSCCGLService.startTest(paper.id, user?.uid || 'guest');
            (currentAttempt as any).id = savedState.attemptId;
          }
        } else {
          currentAttempt = SSCCGLService.startTest(paper.id, user?.uid || 'guest');
        }
        setAttempt(currentAttempt);

        // Calculate time
        const isTopic = ((paper as any).filename || '').includes('topic_wise') || (paper.id || '').includes('topic_wise');
        let durationSecs = isTopic ? 1200 : 7200;
        if (paper.duration) {
          durationSecs = paper.duration <= 300 ? paper.duration * 60 : paper.duration;
        }
        if (savedState && savedState.timeRemaining > 0) {
          // Pause timer while user has exited / closed the test; resume from exact saved remaining seconds
          durationSecs = savedState.timeRemaining;
        }
        setTimeRemaining(durationSecs);

        // Initialize question states
        const initialStates = new Map<string, QuestionState>();
        const allQs = paper.sections.flatMap((s) => s.questions);

        allQs.forEach((q) => {
          let selectedOpt: number | null = null;
          let isAnswered = false;
          let isMarked = false;
          let isVisited = false;

          if (savedState && savedState.questionStates && savedState.questionStates[q.id]) {
            const qs = savedState.questionStates[q.id];
            selectedOpt = qs.selectedOption ?? null;
            isAnswered = !!qs.answered;
            isMarked = !!qs.marked;
            isVisited = !!qs.visited;
          }

          initialStates.set(q.id, {
            answered: isAnswered,
            marked: isMarked,
            selectedOption: selectedOpt,
            timeTaken: 0,
            visited: isVisited,
          });
        });

        if (savedState && savedState.currentQuestionIndex >= 0) {
          setCurrentQuestionIndex(Math.min(savedState.currentQuestionIndex, allQs.length - 1));
        }

        setQuestionStates(initialStates);
        setLastSavedTime(Date.now());
      } catch (err) {
        console.error('Error loading mock test:', err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    loadTest();

    return () => {
      isCancelled = true;
      if (timerRef.current) clearInterval(timerRef.current);
      if (autoSaveRef.current) clearInterval(autoSaveRef.current);
    };
  }, [testId, resume]);

  // 3. Timer Countdown
  useEffect(() => {
    if (!test || timeRemaining <= 0 || isSubmitting) return;

    timerRef.current = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          handleAutoSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [test, timeRemaining > 0, isSubmitting]);

  // 4. State Persistence Ref & Callbacks
  const latestStateRef = useRef({
    test,
    attempt,
    currentQuestionIndex,
    questionStates,
    timeRemaining,
    questionsLength: questions.length,
    filename: (params.filename as string) || (test as any)?.filename,
  });

  useEffect(() => {
    latestStateRef.current = {
      test,
      attempt,
      currentQuestionIndex,
      questionStates,
      timeRemaining,
      questionsLength: questions.length,
      filename: (params.filename as string) || (test as any)?.filename,
    };
  }, [test, attempt, currentQuestionIndex, questionStates, timeRemaining, questions.length, params.filename]);

  const saveProgress = useCallback(async () => {
    const cur = latestStateRef.current;
    if (!cur.test || !cur.attempt || cur.timeRemaining <= 0) return;

    const answersRecord: Record<string, number> = {};
    const questionStatesObj: Record<string, any> = {};

    cur.questionStates.forEach((state, qId) => {
      if (state.selectedOption !== null && state.selectedOption !== undefined) {
        answersRecord[qId] = state.selectedOption;
      }
      questionStatesObj[qId] = state;
    });

    const questionOrder = cur.test.sections.flatMap((s) => s.questions.map((q) => q.id));

    const state: SavedTestState = {
      testId: testId || cur.test.id,
      attemptId: cur.attempt.id || `attempt_${Date.now()}`,
      currentQuestionIndex: cur.currentQuestionIndex,
      timeRemaining: cur.timeRemaining,
      endTime: Date.now() + cur.timeRemaining * 1000,
      questionStates: questionStatesObj,
      answers: answersRecord,
      lastUpdated: Date.now(),
      questionOrder,
      testTitle: cur.test ? formatCleanTestTitle(cur.test.title, cur.filename) : undefined,
      totalQuestions: cur.questionsLength,
      filename: cur.filename,
    };

    try {
      await TestProgressService.saveCurrentTest(state);
      setLastSavedTime(Date.now());
    } catch (e) {
      console.warn('Failed to auto-save test state:', e);
    }
  }, []);

  // Reliable Periodic Auto-Save (Every 5 seconds without resetting on tick)
  useEffect(() => {
    if (!test || !attempt) return;

    const interval = setInterval(() => {
      saveProgress();
    }, 5000);

    return () => {
      clearInterval(interval);
    };
  }, [test?.id, attempt?.id, saveProgress]);

  // Also persist immediately (debounced 250ms) whenever answers or current question change so reloads don't lose recent actions
  useEffect(() => {
    if (!test || !attempt) return;
    const t = setTimeout(() => {
      saveProgress();
    }, 250);
    return () => clearTimeout(t);
  }, [test?.id, attempt?.id, currentQuestionIndex, questionStates, saveProgress]);

  // Web Browser Unload & Reload Protection
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const handleBeforeUnload = () => {
      const cur = latestStateRef.current;
      if (!cur.test || !cur.attempt || cur.timeRemaining <= 0) return;

      const answersRecord: Record<string, number> = {};
      const questionStatesObj: Record<string, any> = {};

      cur.questionStates.forEach((state, qId) => {
        if (state.selectedOption !== null && state.selectedOption !== undefined) {
          answersRecord[qId] = state.selectedOption;
        }
        questionStatesObj[qId] = state;
      });

      const saved: SavedTestState = {
        testId: cur.test.id,
        attemptId: cur.attempt.id || `attempt_${Date.now()}`,
        currentQuestionIndex: cur.currentQuestionIndex,
        timeRemaining: cur.timeRemaining,
        endTime: Date.now() + cur.timeRemaining * 1000,
        questionStates: questionStatesObj,
        answers: answersRecord,
        lastUpdated: Date.now(),
        questionOrder: cur.test.sections.flatMap((s) => s.questions.map((q) => q.id)),
        testTitle: cur.test ? formatCleanTestTitle(cur.test.title, cur.filename) : undefined,
        totalQuestions: cur.questionsLength,
        filename: cur.filename,
      };

      try {
        const serialized = JSON.stringify(saved);
        window.localStorage.setItem(TestProgressService.getScopedActiveKey(saved.testId), serialized);
        if (saved.filename && saved.filename !== saved.testId) {
          window.localStorage.setItem(TestProgressService.getScopedActiveKey(saved.filename), serialized);
        }
      } catch {}
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
    };
  }, []);

  // 5. Option Selection
  const handleSelectOption = (optionIndex: number) => {
    if (!currentQuestion || isSubmitting) return;

    setQuestionStates((prev) => {
      const next = new Map(prev);
      const existing = next.get(currentQuestion.id) || {
        answered: false,
        marked: false,
        selectedOption: null,
        timeTaken: 0,
        visited: true,
      };

      next.set(currentQuestion.id, {
        ...existing,
        selectedOption: optionIndex,
        answered: true,
        visited: true,
      });

      return next;
    });

    // Save immediately on option pick
    setTimeout(() => saveProgress(), 100);
  };

  const handleClearResponse = () => {
    if (!currentQuestion) return;

    setQuestionStates((prev) => {
      const next = new Map(prev);
      const existing = next.get(currentQuestion.id) || {
        answered: false,
        marked: false,
        selectedOption: null,
        timeTaken: 0,
        visited: true,
      };

      next.set(currentQuestion.id, {
        ...existing,
        selectedOption: null,
        answered: false,
      });

      return next;
    });
  };

  const handleToggleMark = () => {
    if (!currentQuestion) return;

    setQuestionStates((prev) => {
      const next = new Map(prev);
      const existing = next.get(currentQuestion.id) || {
        answered: false,
        marked: false,
        selectedOption: null,
        timeTaken: 0,
        visited: true,
      };

      next.set(currentQuestion.id, {
        ...existing,
        marked: !existing.marked,
        visited: true,
      });

      return next;
    });
  };

  const handleNext = () => {
    if (currentQuestionIndex < questions.length - 1) {
      const nextIdx = currentQuestionIndex + 1;
      setCurrentQuestionIndex(nextIdx);

      const nextQ = questions[nextIdx];
      if (nextQ) {
        setQuestionStates((prev) => {
          const nextMap = new Map(prev);
          const st = nextMap.get(nextQ.id);
          if (st && !st.visited) {
            nextMap.set(nextQ.id, { ...st, visited: true });
          }
          return nextMap;
        });
      }
    }
  };

  const handlePrevious = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex((prev) => prev - 1);
    }
  };

  const handleJumpToQuestion = (index: number) => {
    if (index >= 0 && index < questions.length) {
      setCurrentQuestionIndex(index);
      setShowQuestionPalette(false);
    }
  };

  const handleBookmarkToggle = () => {
    if (!currentQuestion || !test) return;
    const nextState = !isBookmarked;
    setIsBookmarked(nextState);
    if (nextState && user?.uid) {
      const cleanTitle = formatCleanTestTitle(
        test.title,
        (params.filename as string) || (test as any)?.filename
      );
      addBookmark(buildBookmarkPayload(currentQuestion, cleanTitle)).catch(() => {});
    }
  };

  // Keyboard navigation for desktop web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable
      ) {
        return;
      }

      const key = e.key.toLowerCase();

      if (key === 'escape') {
        if (showQuestionPalette) setShowQuestionPalette(false);
        else if (showSubmitConfirm) setShowSubmitConfirm(false);
        else if (showBackConfirm) setShowBackConfirm(false);
        return;
      }

      // Do not trigger question shortcuts while submitting or confirmation modal is open
      if (isSubmitting || showSubmitConfirm || showBackConfirm) return;

      if (key === 'q' || key === 'g') {
        e.preventDefault();
        setShowQuestionPalette((prev) => !prev);
        return;
      }

      if (showQuestionPalette) return;

      if (key === 'arrowright' || key === 'n' || key === 'enter') {
        e.preventDefault();
        if (currentQuestionIndex === questions.length - 1 && key === 'enter') {
          setShowSubmitConfirm(true);
        } else {
          handleNext();
        }
      } else if (key === 'arrowleft' || key === 'p') {
        e.preventDefault();
        handlePrevious();
      } else if (['1', '2', '3', '4'].includes(key)) {
        const opt = parseInt(key, 10) - 1;
        if (currentQuestion && opt < (currentQuestion.options?.length || 4)) {
          handleSelectOption(opt);
        }
      } else if (['a', 'b', 'c', 'd'].includes(key)) {
        const opt = ['a', 'b', 'c', 'd'].indexOf(key);
        if (currentQuestion && opt < (currentQuestion.options?.length || 4)) {
          handleSelectOption(opt);
        }
      } else if (key === 'm') {
        handleToggleMark();
      } else if (key === 'c' || key === 'backspace' || key === 'delete') {
        e.preventDefault();
        handleClearResponse();
      } else if (key === 'k') {
        handleBookmarkToggle();
      } else if (key === 's') {
        setShowSubmitConfirm(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentQuestionIndex,
    questions.length,
    currentQuestion,
    questionStates,
    showQuestionPalette,
    showSubmitConfirm,
    showBackConfirm,
    isBookmarked,
    isSubmitting,
  ]);

  // Back confirmation
  const handleExitAttempt = () => {
    saveProgress();
    router.replace('/(tabs)/practice');
  };

  // 6. Test Submission
  const handleAutoSubmit = () => {
    if (Platform.OS === 'web') {
      window.alert('Time is up. Your exam test is being automatically submitted.');
    } else {
      Alert.alert('Time Expired', 'Your test has been automatically submitted.');
    }
    performSubmit();
  };

  const performSubmit = async () => {
    if (isSubmitting) return;
    try {
      setIsSubmitting(true);
      if (!test && questions.length === 0) {
        setIsSubmitting(false);
        return;
      }

      const attemptId = attempt?.id || `attempt_${Date.now()}`;
      const effectiveTestId = test?.id || testId;
      const syncedAnswers: UserAnswer[] = [];

      questionStates.forEach((st, qId) => {
        if (st.answered && st.selectedOption !== null && st.selectedOption !== undefined) {
          const q = questions.find((item) => item.id === qId);
          if (q) {
            const isCorrect = st.selectedOption === q.correctAnswerIndex;
            const isTopic =
              (params.filename as string || '').includes('topic_wise') ||
              (test?.id || '').includes('topic_wise');
            const isDsssb =
              (params.filename as string || '').includes('tgt_pgt') ||
              (test?.id || '').includes('tgt_pgt');
            const isUpessc =
              (params.filename as string || '').includes('upessc_') ||
              (test?.id || '').includes('upessc_');
            const defaultPos = isUpessc ? 3.0 : isTopic ? 2.0 : isDsssb ? 1.0 : 2.5;
            const defaultNeg = isUpessc ? 1.0 : isTopic ? 0.67 : isDsssb ? 0.25 : 0.833;
            const pos = q.marks?.positive ?? defaultPos;
            const neg = q.marks?.negative ?? defaultNeg;

            syncedAnswers.push({
              questionId: qId,
              selectedOption: st.selectedOption,
              timeTaken: st.timeTaken || 0,
              isCorrect,
              marksAwarded: isCorrect ? pos : -neg,
            });
          }
        }
      });

      // Register or update attempt in SSCCGLService
      let currentAttempt: TestAttempt | undefined = SSCCGLService.getAttempt(attemptId);
      if (!currentAttempt) {
        currentAttempt = attempt || {
          id: attemptId,
          testId: effectiveTestId,
          userId: user?.uid || 'guest',
          startTime: new Date(Date.now() - Math.max(0, ((test?.duration ? (test.duration <= 300 ? test.duration * 60 : test.duration) : 7200) - timeRemaining) * 1000)),
          answers: syncedAnswers,
          currentQuestionIndex: 0,
          score: 0,
          totalMarks: test?.totalMarks || 0,
          accuracy: 0,
          status: 'in_progress',
        };
        (SSCCGLService as any).attempts.set(attemptId, currentAttempt);
      }
      if (currentAttempt) {
        currentAttempt.answers = syncedAnswers;
      }
      if (test) {
        (SSCCGLService as any).papers.set(effectiveTestId, test);
        if (params.filename) {
          (SSCCGLService as any).papers.set(params.filename as string, test);
        }
      }

      let analytics = SSCCGLService.submitTest(attemptId);

      const totalTestSecs = test?.duration ? (test.duration <= 300 ? test.duration * 60 : test.duration) : 7200;
      const timeTaken = Math.max(0, totalTestSecs - timeRemaining);

      // Authoritative server-side grading & explanation retrieval
      const serverGrade = await SSCCGLService.submitPaperToServer({
        filename: (params.filename as string) || (test as any)?.filename,
        testId: effectiveTestId,
        attemptId,
        answers: syncedAnswers.map((a) => ({
          questionId: a.questionId,
          selectedOption: a.selectedOption,
          timeTaken: a.timeTaken,
        })),
        timeTakenSeconds: timeTaken,
      });

      if (serverGrade?.success && Array.isArray(serverGrade.gradedAnswers)) {
        const gradedByQId = new Map<string, any>(
          serverGrade.gradedAnswers.map((g: any) => [String(g.questionId), g])
        );
        syncedAnswers.forEach((ans) => {
          const g = gradedByQId.get(String(ans.questionId));
          if (g) {
            ans.isCorrect = g.isCorrect;
            ans.marksAwarded = g.marksAwarded;
          }
        });
        if (test?.sections) {
          test.sections.forEach((sec) => {
            sec.questions.forEach((q) => {
              const g = gradedByQId.get(String(q.id));
              if (g) {
                q.correctAnswerIndex = g.correctAnswerIndex;
                q.correctAnswerText = g.correctAnswerText;
                q.explanation = g.explanation;
                if (Array.isArray(g.keyConcepts)) q.keyConcepts = g.keyConcepts;
              }
            });
          });
          await SSCCGLService.cacheGradedPaper(
            test,
            (params.filename as string) || (test as any)?.filename
          );
        }
        analytics = {
          testId: effectiveTestId,
          attemptId,
          overallScore: serverGrade.overallScore,
          totalMarks: serverGrade.totalMarks,
          accuracy: serverGrade.accuracy,
          timeTaken: serverGrade.timeTaken ?? timeTaken,
          sectionAnalytics: serverGrade.sectionAnalytics || [],
          strengthAreas: analytics?.strengthAreas || [],
          weaknessAreas: analytics?.weaknessAreas || [],
          recommendations: analytics?.recommendations || [],
          answers: syncedAnswers,
        };
      }

      // Direct fallback calculation if analytics is null
      const totalCorrect = serverGrade?.totalCorrect ?? syncedAnswers.filter((a) => a.isCorrect).length;
      const totalAttempted = serverGrade?.totalAttempted ?? syncedAnswers.length;
      const totalQuestions = serverGrade?.totalQuestions ?? questions.length;
      const totalIncorrect = serverGrade?.totalIncorrect ?? syncedAnswers.filter((a) => !a.isCorrect).length;
      const totalUnattempted = serverGrade?.totalUnattempted ?? Math.max(0, totalQuestions - totalAttempted);
      const overallScore = serverGrade?.overallScore ?? syncedAnswers.reduce((sum, ans) => sum + ans.marksAwarded, 0);
      const accuracy = serverGrade?.accuracy ?? (totalAttempted > 0 ? (totalCorrect / totalAttempted) * 100 : 0);

      if (!analytics) {
        const sectionMap = new Map<string, { attempted: number; correct: number; incorrect: number; score: number; maxScore: number; timeTaken: number; total: number }>();
        questions.forEach((q) => {
          const sId = q.sectionId || 'main';
          if (!sectionMap.has(sId)) {
            sectionMap.set(sId, { attempted: 0, correct: 0, incorrect: 0, score: 0, maxScore: 0, timeTaken: 0, total: 0 });
          }
          const sStat = sectionMap.get(sId)!;
          sStat.total++;
          sStat.maxScore += (q.marks?.positive ?? 2);
        });

        syncedAnswers.forEach((ans) => {
          const q = questions.find((item) => item.id === ans.questionId);
          const sId = q?.sectionId || 'main';
          const sStat = sectionMap.get(sId);
          if (sStat) {
            sStat.attempted++;
            if (ans.isCorrect) sStat.correct++;
            else sStat.incorrect++;
            sStat.score += ans.marksAwarded;
            sStat.timeTaken += (ans.timeTaken || 0);
          }
        });

        const sectionAnalytics = Array.from(sectionMap.entries()).map(([sId, stat]) => ({
          sectionId: sId,
          sectionTitle: test?.sections?.find((s) => s.id === sId)?.title || sId,
          attempted: stat.attempted,
          correct: stat.correct,
          incorrect: stat.incorrect,
          skipped: Math.max(0, stat.total - stat.attempted),
          accuracy: stat.attempted > 0 ? (stat.correct / stat.attempted) * 100 : 0,
          score: stat.score,
          maxScore: stat.maxScore,
          timeTaken: stat.timeTaken,
          averageTimePerQuestion: stat.attempted > 0 ? stat.timeTaken / stat.attempted : 0,
        }));

        analytics = {
          testId: effectiveTestId,
          attemptId,
          overallScore,
          totalMarks: test?.totalMarks || (totalQuestions * 2),
          accuracy,
          timeTaken,
          sectionAnalytics,
          strengthAreas: [],
          weaknessAreas: [],
          recommendations: [],
          answers: syncedAnswers,
        };
      }

      const questionStatesObj: Record<string, any> = {};
      questionStates.forEach((val, k) => {
        questionStatesObj[k] = val;
      });

      await TestProgressService.saveTestResult({
        ...analytics,
        totalQuestions,
        totalCorrect,
        totalIncorrect,
        totalUnattempted,
        answers: syncedAnswers,
        userAnswers: syncedAnswers.map((a) => a.selectedOption),
        questionStates: questionStatesObj,
        date: new Date().toISOString(),
        testTitle: test?.title ? formatCleanTestTitle(test.title, (params.filename as string) || (test as any)?.filename) : undefined,
        filename: (params.filename as string) || (test as any)?.filename,
        questionOrder: questions.map((q) => q.id),
      });

      const clearTargets = Array.from(
        new Set([testId, effectiveTestId, params.filename as string].filter(Boolean))
      );
      await Promise.all(clearTargets.map((id) => TestProgressService.clearTestProgress(id)));

      router.replace({
        pathname: '/test-result',
        params: {
          attemptId,
          testId,
          filename: params.filename as string,
        },
      } as any);
    } catch (err) {
      console.error('Submission error:', err);
      setIsSubmitting(false);
    }
  };

  // Helper Stats for Palette
  const getQuestionStatus = (qId: string, idx: number) => {
    const st = questionStates.get(qId);
    const isCurrent = idx === currentQuestionIndex;
    const isAns = !!st?.answered && st.selectedOption !== null && st.selectedOption !== undefined;
    const isMark = !!st?.marked;

    if (isAns && isMark) return 'answered-marked';
    if (isMark) return 'marked';
    if (isAns) return 'answered';
    if (st?.visited || isCurrent) return 'not-answered';
    return 'not-visited';
  };

  const stats = {
    answered: 0,
    notAnswered: 0,
    marked: 0,
    notVisited: 0,
  };

  questions.forEach((q, idx) => {
    const s = getQuestionStatus(q.id, idx);
    if (s === 'answered' || s === 'answered-marked') stats.answered++;
    else if (s === 'marked') stats.marked++;
    else if (s === 'not-answered') stats.notAnswered++;
    else stats.notVisited++;
  });

  // Time format
  const formatTime = (secs: number) => {
    const total = Math.max(0, secs);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) {
      return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Danger timer when under 5 mins
  const isTimeUrgent = timeRemaining > 0 && timeRemaining <= 300;

  if (isSubmitting) {
    return (
      <View style={[styles.centerLoading, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={[styles.loadingText, { color: colors.text, fontWeight: '700', marginTop: 12 }]}>
          Submitting your test...
        </Text>
        <Text style={[styles.loadingText, { color: colors.muted, fontSize: 13, marginTop: 4, textAlign: 'center', paddingHorizontal: 24 }]}>
          Computing your score, rank analytics, and detailed solutions. Please wait.
        </Text>
      </View>
    );
  }

  if (loading || !test || !currentQuestion) {
    return (
      <View style={[styles.centerLoading, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={[styles.loadingText, { color: colors.muted }]}>
          Preparing examination environment...
        </Text>
      </View>
    );
  }

  // Active question text & options depending on language
  const qText =
    language === 'hindi' && currentQuestion.questionTextHindi
      ? currentQuestion.questionTextHindi
      : currentQuestion.questionText;

  const qOpts =
    language === 'hindi' && currentQuestion.optionsHindi && currentQuestion.optionsHindi.length > 0
      ? currentQuestion.optionsHindi
      : currentQuestion.options;

  // Render Palette Content
  const renderPaletteContent = (isMobile?: boolean) => {
    const filteredQuestionIndices = questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q, idx }) => {
        if (paletteFilter === 'all') return true;
        const s = getQuestionStatus(q.id, idx);
        if (paletteFilter === 'answered') return s === 'answered' || s === 'answered-marked';
        if (paletteFilter === 'unanswered') return s === 'not-answered';
        if (paletteFilter === 'marked') return s === 'marked' || s === 'answered-marked';
        if (paletteFilter === 'not-visited') return s === 'not-visited';
        return true;
      });

    return (
      <View style={[styles.paletteInner, isMobile && styles.paletteInnerMobile]}>
        {/* Interactive Filter Chips */}
        <View style={[styles.legendGrid, { borderBottomColor: colors.line }]}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setPaletteFilter('all')}
            style={[
              styles.legendFilterChip,
              {
                backgroundColor: paletteFilter === 'all' ? colors.surface2 : 'transparent',
                borderColor: paletteFilter === 'all' ? colors.accent : colors.line,
              },
            ]}
          >
            <Text
              style={[
                styles.legendText,
                {
                  color: colors.text,
                  fontWeight: paletteFilter === 'all' ? '700' : '500',
                },
              ]}
            >
              All ({questions.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setPaletteFilter(paletteFilter === 'answered' ? 'all' : 'answered')}
            style={[
              styles.legendFilterChip,
              {
                backgroundColor: paletteFilter === 'answered' ? colors.successBg : 'transparent',
                borderColor: paletteFilter === 'answered' ? colors.success : colors.line,
              },
            ]}
          >
            <View style={[styles.shapeBadge, { backgroundColor: colors.successBg, borderColor: colors.success }]}>
              <Check size={11} color={colors.success} />
            </View>
            <Text
              style={[
                styles.legendText,
                {
                  color: colors.text,
                  fontWeight: paletteFilter === 'answered' ? '700' : '500',
                },
              ]}
            >
              Answered ({stats.answered})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setPaletteFilter(paletteFilter === 'unanswered' ? 'all' : 'unanswered')}
            style={[
              styles.legendFilterChip,
              {
                backgroundColor: paletteFilter === 'unanswered' ? colors.dangerBg : 'transparent',
                borderColor: paletteFilter === 'unanswered' ? colors.danger : colors.line,
              },
            ]}
          >
            <View style={[styles.shapeBadge, { backgroundColor: colors.dangerBg, borderColor: colors.danger }]}>
              <View style={[styles.dotMarker, { backgroundColor: colors.danger }]} />
            </View>
            <Text
              style={[
                styles.legendText,
                {
                  color: colors.text,
                  fontWeight: paletteFilter === 'unanswered' ? '700' : '500',
                },
              ]}
            >
              Unanswered ({stats.notAnswered})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setPaletteFilter(paletteFilter === 'marked' ? 'all' : 'marked')}
            style={[
              styles.legendFilterChip,
              {
                backgroundColor: paletteFilter === 'marked' ? colors.accent + '25' : 'transparent',
                borderColor: paletteFilter === 'marked' ? colors.accent : colors.line,
              },
            ]}
          >
            <View style={[styles.shapeBadge, { backgroundColor: colors.surface2, borderColor: colors.accent }]}>
              <Flag size={11} color={colors.accent} fill={colors.accent} />
            </View>
            <Text
              style={[
                styles.legendText,
                {
                  color: colors.text,
                  fontWeight: paletteFilter === 'marked' ? '700' : '500',
                },
              ]}
            >
              Marked ({stats.marked})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setPaletteFilter(paletteFilter === 'not-visited' ? 'all' : 'not-visited')}
            style={[
              styles.legendFilterChip,
              {
                backgroundColor: paletteFilter === 'not-visited' ? colors.surface2 : 'transparent',
                borderColor: paletteFilter === 'not-visited' ? colors.muted : colors.line,
              },
            ]}
          >
            <View style={[styles.shapeBadge, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              <View style={[styles.dotMarker, { backgroundColor: colors.muted }]} />
            </View>
            <Text
              style={[
                styles.legendText,
                {
                  color: colors.muted,
                  fontWeight: paletteFilter === 'not-visited' ? '700' : '500',
                },
              ]}
            >
              Not Visited ({stats.notVisited})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Questions Matrix */}
        <ScrollView
          style={styles.paletteScroll}
          contentContainerStyle={[styles.paletteScrollContent, isMobile && { paddingBottom: 24 }]}
          showsVerticalScrollIndicator={true}
        >
          {filteredQuestionIndices.length === 0 ? (
            <View style={styles.paletteEmptyFilter}>
              <Text style={[styles.paletteEmptyFilterText, { color: colors.muted }]}>
                No questions matching "{paletteFilter}".
              </Text>
              <TouchableOpacity
                onPress={() => setPaletteFilter('all')}
                style={[styles.paletteResetBtn, { backgroundColor: colors.surface2, borderColor: colors.line }]}
              >
                <Text style={[styles.paletteResetBtnText, { color: colors.text }]}>Show All ({questions.length})</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={[styles.gridNumbers, isMobile && styles.gridNumbersMobile]}>
              {filteredQuestionIndices.map(({ q, idx }) => {
                const status = getQuestionStatus(q.id, idx);
                const isCurrent = idx === currentQuestionIndex;

                let badgeBg: string = colors.surface;
                let badgeBorder: string = colors.line;
                let textCol: string = colors.muted;

                if (status === 'answered') {
                  badgeBg = colors.successBg;
                  badgeBorder = colors.success;
                  textCol = colors.success;
                } else if (status === 'answered-marked') {
                  badgeBg = colors.successBg;
                  badgeBorder = colors.accent;
                  textCol = colors.text;
                } else if (status === 'marked') {
                  badgeBg = colors.surface2;
                  badgeBorder = colors.accent;
                  textCol = colors.accent;
                } else if (status === 'not-answered') {
                  badgeBg = colors.dangerBg;
                  badgeBorder = colors.danger;
                  textCol = colors.danger;
                }

                if (isCurrent) {
                  badgeBorder = colors.accent;
                }

                return (
                  <TouchableOpacity
                    key={q.id}
                    style={[
                      styles.numButton,
                      {
                        backgroundColor: badgeBg,
                        borderColor: badgeBorder,
                        borderWidth: isCurrent ? 2 : 1,
                        borderRadius: radii.input,
                      },
                      isCurrent && { shadowColor: colors.accent, elevation: 3 },
                    ]}
                    onPress={() => handleJumpToQuestion(idx)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.numText,
                        {
                          color: textCol,
                          fontWeight: isCurrent ? '800' : '700',
                        },
                      ]}
                    >
                      {idx + 1}
                    </Text>
                    {status === 'marked' && (
                      <View style={styles.cornerFlag}>
                        <Flag size={8} color={colors.accent} fill={colors.accent} />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </ScrollView>

        {/* Mobile Palette Bottom Footer */}
        {isMobile && (
          <View
            style={[
              styles.paletteMobileFooter,
              { borderTopColor: colors.line, backgroundColor: colors.surface2 },
            ]}
          >
            <View style={styles.paletteFooterLeft}>
              <Text style={[styles.paletteFooterLabel, { color: colors.muted }]}>
                Current:
              </Text>
              <Text style={[styles.paletteFooterValue, { color: colors.text }]}>
                Q{currentQuestionIndex + 1}
              </Text>
            </View>

            <TouchableOpacity
              style={[
                styles.paletteFooterCloseBtn,
                { backgroundColor: colors.accent },
              ]}
              onPress={() => setShowQuestionPalette(false)}
              activeOpacity={0.8}
            >
              <Text style={[styles.paletteFooterCloseText, { color: colors.accentText }]}>
                Resume Test
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Sticky Distraction-Free Top Bar */}
      <View
        style={[
          styles.topBar,
          { borderBottomColor: colors.line, backgroundColor: colors.surface },
          isNarrow && { paddingHorizontal: 10, paddingVertical: 8, gap: 6 },
        ]}
      >
        <View style={[styles.topBarLeft, isNarrow && { gap: 6 }]}>
          <TouchableOpacity
            style={[styles.exitBtn, { borderColor: colors.line, backgroundColor: colors.surface2 }]}
            onPress={() => setShowBackConfirm(true)}
            activeOpacity={0.7}
            accessibilityLabel="Exit test session"
          >
            <ArrowLeft size={16} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.testMetaWrap}>
            <Text
              style={[
                styles.testTitleText,
                {
                  color: colors.text,
                  fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
                },
              ]}
              numberOfLines={1}
            >
              {formatCleanTestTitle(test.title, (params.filename as string) || (test as any)?.filename)}
            </Text>
            {test.sections && test.sections.length > 1 ? (
              <Text style={[styles.sectionMetaText, { color: colors.muted }]}>
                {test.sections[0].title}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={[styles.topBarRight, isNarrow && { gap: 6 }]}>
          {/* Saved indicator */}
          {lastSavedTime && !isNarrow && (
            <View style={styles.savedBadge}>
              <CheckCircle2 size={12} color={colors.success} />
              <Text style={[styles.savedText, { color: colors.muted }]}>Saved</Text>
            </View>
          )}

          {/* Countdown Timer */}
          <View
            style={[
              styles.timerBadge,
              isNarrow && { paddingHorizontal: 7, paddingVertical: 5, gap: 4 },
              {
                backgroundColor: isTimeUrgent ? colors.dangerBg : colors.surface2,
                borderColor: isTimeUrgent ? colors.danger : colors.line,
              },
            ]}
          >
            <Clock size={isNarrow ? 12 : 14} color={isTimeUrgent ? colors.danger : colors.muted} />
            <Text
              style={[
                styles.timerText,
                isNarrow && { fontSize: 12.5 },
                {
                  color: isTimeUrgent ? colors.danger : colors.text,
                  fontWeight: isTimeUrgent ? '800' : '700',
                },
              ]}
            >
              {formatTime(timeRemaining)}
            </Text>
          </View>

          {/* Mobile Palette Trigger */}
          {!isDesktop && (
            <TouchableOpacity
              style={[
                styles.paletteTriggerBtn,
                isNarrow && { paddingHorizontal: 7, paddingVertical: 5, gap: 4 },
                { borderColor: colors.line, backgroundColor: colors.surface },
              ]}
              onPress={() => setShowQuestionPalette(true)}
              activeOpacity={0.7}
            >
              <Grid size={isNarrow ? 13 : 15} color={colors.text} />
              <Text style={[styles.paletteTriggerText, isNarrow && { fontSize: 11.5 }, { color: colors.text }]}>
                {stats.answered}/{questions.length}
              </Text>
            </TouchableOpacity>
          )}

          {/* Primary Submit Button */}
          <Button
            title="Submit"
            variant="primary"
            size="sm"
            onPress={() => setShowSubmitConfirm(true)}
            icon={<Send size={13} color={colors.accentText} />}
          />
        </View>
      </View>

      {/* Main Examination View (Two-column on wide screens) */}
      <View style={styles.workspaceRow}>
        {/* Left Column: Active Question */}
        <ScrollView
          style={styles.questionScroll}
          contentContainerStyle={styles.questionScrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.questionCenterWrapper}>
            {/* Question Card */}
            <View
              style={[
                styles.questionBox,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.line,
                  borderRadius: radii.card,
                },
              ]}
            >
              {/* Question Sub-Header */}
              <View style={[styles.qHeaderRow, { borderBottomColor: colors.line }]}>
                <View style={styles.qNumWrap}>
                  <Text style={[styles.qIndexText, { color: colors.text }]}>
                    Question {currentQuestionIndex + 1} of {questions.length}
                  </Text>
                </View>

                <View style={styles.qActionsRight}>
                  {currentQuestion.questionTextHindi && (
                    <TouchableOpacity
                      style={[styles.langToggleBtn, { backgroundColor: colors.surface2, borderColor: colors.line }]}
                      onPress={() => setLanguage((l) => (l === 'english' ? 'hindi' : 'english'))}
                    >
                      <Globe size={13} color={colors.text} />
                      <Text style={[styles.langToggleText, { color: colors.text }]}>
                        {language === 'english' ? 'हिंदी' : 'English'}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.actionIconButton,
                      {
                        backgroundColor: currentState?.marked ? colors.accent : colors.surface2,
                        borderColor: currentState?.marked ? colors.accent : colors.line,
                      },
                    ]}
                    onPress={handleToggleMark}
                    accessibilityLabel="Mark question for review"
                  >
                    <Flag
                      size={14}
                      color={currentState?.marked ? colors.accentText : colors.muted}
                      fill={currentState?.marked ? colors.accentText : 'none'}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.actionIconButton,
                      {
                        backgroundColor: isBookmarked ? colors.accent : colors.surface2,
                        borderColor: isBookmarked ? colors.accent : colors.line,
                      },
                    ]}
                    onPress={handleBookmarkToggle}
                    accessibilityLabel="Bookmark question"
                  >
                    <Bookmark
                      size={14}
                      color={isBookmarked ? colors.accentText : colors.muted}
                      fill={isBookmarked ? colors.accentText : 'none'}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.actionIconButton,
                      {
                        backgroundColor: colors.surface2,
                        borderColor: colors.line,
                      },
                    ]}
                    onPress={() => {
                      if (!currentQuestion) return;
                      setReportTarget({
                        questionId: currentQuestion.id,
                        questionNumber: currentQuestionIndex + 1,
                        questionText: cleanHtml(qText),
                        testId: test?.id || String(params.filename || 'unknown'),
                        testTitle: test?.title || String(params.title || ''),
                        filename: params.filename ? String(params.filename) : undefined,
                      });
                    }}
                    accessibilityLabel="Report question"
                  >
                    <AlertTriangle size={14} color={colors.muted} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Question Body Text */}
              <View style={styles.qTextContainer}>
                <FormattedQuestionText text={cleanHtml(qText)} />
              </View>

              {/* Options */}
              <View style={styles.optionsList}>
                {qOpts.map((opt, idx) => {
                  const letter = String.fromCharCode(65 + idx);
                  const isSelected = currentState?.selectedOption === idx;

                  return (
                    <TouchableOpacity
                      key={idx}
                      style={[
                        styles.optionBtn,
                        {
                          backgroundColor: isSelected ? colors.surface2 : colors.surface,
                          borderColor: isSelected ? colors.accent : colors.line,
                          borderRadius: radii.button,
                        },
                      ]}
                      onPress={() => handleSelectOption(idx)}
                      activeOpacity={0.7}
                    >
                      <View
                        style={[
                          styles.optionBadge,
                          {
                            backgroundColor: isSelected ? colors.accent : colors.surface2,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.optionBadgeText,
                            { color: isSelected ? colors.accentText : colors.text },
                          ]}
                        >
                          {letter}
                        </Text>
                      </View>

                      <Text style={[styles.optionLabel, { color: colors.text }]}>
                        {cleanHtml(opt)}
                      </Text>

                      <View style={[styles.kbdNum, { backgroundColor: colors.surface2 }]}>
                        <Text style={[styles.kbdNumText, { color: colors.muted }]}>
                          {idx + 1}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Bottom Actions Row */}
            <View style={[styles.bottomControls, !isDesktop && { flexDirection: 'column', alignItems: 'stretch', gap: 10 }]}>
              {!isDesktop ? (
                <>
                  <View style={[styles.middleButtons, { justifyContent: 'space-between', width: '100%' }]}>
                    {(() => {
                      const hasSelection =
                        currentState?.selectedOption !== null &&
                        currentState?.selectedOption !== undefined;
                      return (
                        <View style={!hasSelection ? { opacity: 0.35 } : undefined}>
                          <Button
                            title="Clear"
                            variant="ghost"
                            size="sm"
                            disabled={!hasSelection}
                            onPress={handleClearResponse}
                            icon={<RotateCcw size={13} color={colors.muted} />}
                          />
                        </View>
                      );
                    })()}
                    <Button
                      title={currentState?.marked ? 'Unmark' : 'Mark for Review'}
                      variant="secondary"
                      size="sm"
                      onPress={handleToggleMark}
                      icon={
                        <Flag
                          size={13}
                          color={currentState?.marked ? colors.accent : colors.muted}
                        />
                      }
                    />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
                    <Button
                      title="Previous"
                      variant="secondary"
                      size="md"
                      onPress={handlePrevious}
                      disabled={currentQuestionIndex === 0}
                      icon={<ChevronLeft size={16} color={colors.text} />}
                      style={{ flex: 1 }}
                    />
                    {currentQuestionIndex === questions.length - 1 ? (
                      <Button
                        title="Submit Test"
                        variant="primary"
                        size="md"
                        onPress={() => setShowSubmitConfirm(true)}
                        iconRight={<Send size={15} color={colors.accentText} />}
                        style={{ flex: 1 }}
                      />
                    ) : (
                      <Button
                        title="Save & Next"
                        variant="primary"
                        size="md"
                        onPress={handleNext}
                        iconRight={<ChevronRight size={16} color={colors.accentText} />}
                        style={{ flex: 1 }}
                      />
                    )}
                  </View>
                </>
              ) : (
                <>
                  <Button
                    title="Previous"
                    variant="secondary"
                    size="md"
                    onPress={handlePrevious}
                    disabled={currentQuestionIndex === 0}
                    icon={<ChevronLeft size={16} color={colors.text} />}
                  />

                  <View style={styles.middleButtons}>
                    {(() => {
                      const hasSelection =
                        currentState?.selectedOption !== null &&
                        currentState?.selectedOption !== undefined;
                      return (
                        <View style={!hasSelection ? { opacity: 0.35 } : undefined}>
                          <Button
                            title="Clear"
                            variant="ghost"
                            size="sm"
                            disabled={!hasSelection}
                            onPress={handleClearResponse}
                            icon={<RotateCcw size={13} color={colors.muted} />}
                          />
                        </View>
                      );
                    })()}
                    <Button
                      title={currentState?.marked ? 'Unmark' : 'Mark for Review'}
                      variant="secondary"
                      size="sm"
                      onPress={handleToggleMark}
                      icon={
                        <Flag
                          size={13}
                          color={currentState?.marked ? colors.accent : colors.muted}
                        />
                      }
                    />
                  </View>

                  {currentQuestionIndex === questions.length - 1 ? (
                    <Button
                      title="Submit Test"
                      variant="primary"
                      size="md"
                      onPress={() => setShowSubmitConfirm(true)}
                      iconRight={<Send size={15} color={colors.accentText} />}
                    />
                  ) : (
                    <Button
                      title="Save & Next"
                      variant="primary"
                      size="md"
                      onPress={handleNext}
                      iconRight={<ChevronRight size={16} color={colors.accentText} />}
                    />
                  )}
                </>
              )}
            </View>

            {Platform.OS === 'web' && width >= 768 && (
              <Text
                style={{
                  fontSize: 11.5,
                  color: colors.muted,
                  textAlign: 'center',
                  marginTop: -18,
                  marginBottom: 24,
                }}
              >
                Shortcuts: A–D / 1–4 Select · ←/→ or P/N Prev/Next · M Mark · C Clear · K Bookmark · Q Palette · S Submit
              </Text>
            )}
          </View>
        </ScrollView>

        {/* Right Column: Question Palette (Sticky on desktop) */}
        {isDesktop && (
          <View
            style={[
              styles.desktopPaletteRail,
              {
                backgroundColor: colors.surface,
                borderLeftColor: colors.line,
              },
            ]}
          >
            <View style={[styles.desktopPaletteHeader, { borderBottomColor: colors.line }]}>
              <Text style={[styles.desktopPaletteTitle, { color: colors.text }]}>
                Question Palette
              </Text>
              <Text style={[styles.desktopPaletteSub, { color: colors.muted }]}>
                {stats.answered} of {questions.length} Answered
              </Text>
            </View>
            {renderPaletteContent()}
          </View>
        )}
      </View>

      {/* Mobile Question Palette Modal */}
      {!isDesktop && (
        <Modal
          visible={showQuestionPalette}
          onClose={() => setShowQuestionPalette(false)}
          title="Question Palette"
          maxWidth={460}
          noPadding
        >
          {renderPaletteContent(true)}
        </Modal>
      )}

      {/* Submit Confirmation Dialog */}
      <Modal
        visible={showSubmitConfirm}
        onClose={() => setShowSubmitConfirm(false)}
        title="Submit Examination?"
      >
        <View style={styles.confirmModalContent}>
          <Text style={[styles.confirmSubtitle, { color: colors.muted }]}>
            Review your progress before finalizing. Once submitted, your score and detailed solutions will be computed immediately.
          </Text>

          <View style={[styles.statsSummaryGrid, { backgroundColor: colors.surface2, borderColor: colors.line }]}>
            <View style={styles.summaryItem}>
              <Text style={[styles.summaryVal, { color: colors.success }]}>
                {stats.answered}
              </Text>
              <Text style={[styles.summaryLbl, { color: colors.muted }]}>Answered</Text>
            </View>

            <View style={styles.summaryItem}>
              <Text style={[styles.summaryVal, { color: colors.danger }]}>
                {stats.notAnswered + stats.notVisited}
              </Text>
              <Text style={[styles.summaryLbl, { color: colors.muted }]}>Unanswered</Text>
            </View>

            <View style={styles.summaryItem}>
              <Text style={[styles.summaryVal, { color: colors.accent }]}>
                {stats.marked}
              </Text>
              <Text style={[styles.summaryLbl, { color: colors.muted }]}>Marked</Text>
            </View>
          </View>

          <View style={styles.modalActionRow}>
            <Button
              title="Continue Test"
              variant="secondary"
              onPress={() => setShowSubmitConfirm(false)}
              style={{ flex: 1 }}
            />
            <Button
              title="Yes, Submit Test"
              variant="primary"
              loading={isSubmitting}
              onPress={() => {
                setShowSubmitConfirm(false);
                performSubmit();
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      {/* Back / Exit Confirmation Dialog */}
      <Modal
        visible={showBackConfirm}
        onClose={() => setShowBackConfirm(false)}
        title="Pause and Exit Test?"
      >
        <View style={styles.confirmModalContent}>
          <Text style={[styles.confirmSubtitle, { color: colors.muted }]}>
            Your answers and remaining time will be saved locally. You can resume this mock test anytime from your dashboard.
          </Text>

          <View style={styles.modalActionRow}>
            <Button
              title="Resume Test"
              variant="primary"
              onPress={() => setShowBackConfirm(false)}
              style={{ flex: 1 }}
            />
            <Button
              title="Save & Exit"
              variant="secondary"
              onPress={() => {
                setShowBackConfirm(false);
                handleExitAttempt();
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      <ReportQuestionModal
        visible={!!reportTarget}
        target={reportTarget}
        onClose={() => setReportTarget(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
  },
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
  topBar: {
    borderBottomWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  exitBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  testMetaWrap: {
    flex: 1,
    minWidth: 0,
  },
  testTitleText: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sectionMetaText: {
    fontSize: 12,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 0,
  },
  savedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  savedText: {
    fontSize: 11,
    fontWeight: '600',
  },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  timerText: {
    fontSize: 14,
    letterSpacing: 0.5,
  },
  paletteTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  paletteTriggerText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  workspaceRow: {
    flex: 1,
    flexDirection: 'row',
    minWidth: 0,
  },
  questionScroll: {
    flex: 1,
    minWidth: 0,
  },
  questionScrollContent: {
    padding: 16,
    alignItems: 'center',
  },
  questionCenterWrapper: {
    maxWidth: 780,
    width: '100%',
  },
  questionBox: {
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 20,
  },
  qHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  qNumWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qIndexText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  qActionsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  langToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  langToggleText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  actionIconButton: {
    width: 30,
    height: 30,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qTextContainer: {
    padding: 20,
  },
  qText: {
    fontSize: 18,
    fontWeight: '600',
    lineHeight: 26,
    letterSpacing: -0.2,
  },
  optionsList: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 12,
  },
  optionBtn: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  optionBadge: {
    width: 26,
    height: 26,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionBadgeText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  optionLabel: {
    flex: 1,
    fontSize: 14.5,
    lineHeight: 21,
  },
  kbdNum: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  kbdNumText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  bottomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 32,
    flexWrap: 'wrap',
  },
  middleButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  desktopPaletteRail: {
    width: 280,
    borderLeftWidth: 1,
    flexDirection: 'column',
  },
  desktopPaletteHeader: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  desktopPaletteTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  desktopPaletteSub: {
    fontSize: 12,
    marginTop: 2,
  },
  paletteInner: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    padding: 14,
  },
  paletteInnerMobile: {
    padding: 0,
  },
  legendGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  legendFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shapeBadge: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotMarker: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendText: {
    fontSize: 11.5,
  },
  paletteScroll: {
    flex: 1,
    minHeight: 0,
  },
  paletteScrollContent: {
    padding: 12,
  },
  gridNumbers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: 8,
  },
  gridNumbersMobile: {
    justifyContent: 'center',
    gap: 7,
  },
  numButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  numText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cornerFlag: {
    position: 'absolute',
    top: 2,
    right: 2,
  },
  paletteEmptyFilter: {
    paddingVertical: 36,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    gap: 12,
  },
  paletteEmptyFilterText: {
    fontSize: 13,
  },
  paletteResetBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  paletteResetBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  paletteMobileFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    flexShrink: 0,
  },
  paletteFooterLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  paletteFooterLabel: {
    fontSize: 12,
  },
  paletteFooterValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  paletteFooterCloseBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 6,
  },
  paletteFooterCloseText: {
    fontSize: 12,
    fontWeight: '700',
  },
  confirmModalContent: {
    paddingTop: 8,
  },
  confirmSubtitle: {
    fontSize: 13.5,
    lineHeight: 19,
    marginBottom: 18,
  },
  statsSummaryGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    padding: 14,
    borderWidth: 1,
    borderRadius: 10,
    marginBottom: 20,
  },
  summaryItem: {
    alignItems: 'center',
  },
  summaryVal: {
    fontSize: 22,
    fontWeight: '800',
  },
  summaryLbl: {
    fontSize: 12,
    marginTop: 2,
  },
  modalActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
