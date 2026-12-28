import React, { useState } from 'react';
import { router } from 'expo-router';
import {
  CalendarDays,
  ChevronRight,
  Clock,
  FileText,
  BookOpen,
  Play,
  Target,
  Flame,
  Copy,
  Sparkles,
  GraduationCap,
  School,
  LibraryBig,
  BookMarked,
} from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { useSub } from '@/context/subscription-context';
import { useExam } from '@/context/exam-context';
import type { SavedTestState, TestResult } from '@/services/test-progress-service';
import type { ServerPaper } from '@/services/paper-service';
import type { ExamCardItem } from '../first-visit/ExamPicker';
import LegalFooter from '../chalkboard/LegalFooter';
import SpotlightTarget from '../SpotlightTarget';
import { StudyHeader } from './StudyHeader';

function PaperList({ papers, quizzes = false }: { papers: ServerPaper[]; quizzes?: boolean }) {
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      {(expanded ? papers : papers.slice(0, 5)).map((p) => (
        <button
          className="as-row"
          key={p.filename || p.id}
          onClick={() =>
            router.push(
              quizzes
                ? { pathname: '/mock-test', params: { filename: p.filename } }
                : {
                    pathname: '/test-instructions',
                    params: { testId: p.testId || p.id, filename: p.filename },
                  },
            )
          }
        >
          <span className="as-tile blue">
            <FileText />
          </span>
          <span className="as-grow">
            {p.title || p.filename}
            <small>
              {p.totalQuestions
                ? p.totalQuestions + t(' questions', ' प्रश्न')
                : t('Practice test', 'अभ्यास टेस्ट')}
            </small>
          </span>
          <span className="as-link">{t('Start', 'शुरू करें')}</span>
          <ChevronRight size={17} />
        </button>
      ))}
      {papers.length > 5 && (
        <button className="as-link" onClick={() => setExpanded(!expanded)}>
          {expanded
            ? t('Show fewer', 'कम देखें')
            : t('View all', 'सभी देखें') + ' (' + papers.length + ')'}
        </button>
      )}
    </>
  );
}

type LandingProps = {
  cards: ExamCardItem[];
  sampleMocks: ServerPaper[];
  onSelect: (id: ExamCardItem['id']) => void;
};
export function Landing({ cards, sampleMocks, onSelect }: LandingProps) {
  const { t } = useLanguage();
  const symbols = [GraduationCap, School, BookMarked, LibraryBig];
  const subtitles = [
    t('Delhi GNCTD, KVS and NVS', 'दिल्ली GNCTD, KVS एवं NVS'),
    t(
      'Principal, Headmaster, VP, TGT and PGT',
      'प्रधानाचार्य, प्रधानाध्यापक, उप प्रधानाचार्य, टीजीटी एवं पीजीटी',
    ),
    t('Trained Graduate Teacher', 'प्रशिक्षित स्नातक शिक्षक'),
    t('Post Graduate Teacher', 'स्नातकोत्तर शिक्षक'),
  ];
  return (
    <div className="as-ui as-root">
      <StudyHeader guest />
      <div className="as-scroll">
        <main className="as-wrap">
          <section className="as-hero">
            <span className="as-kicker">{t('Teaching exams', 'शिक्षक भर्ती परीक्षाएँ')}</span>
            <h1>
              {t('Which exam are you preparing for?', 'आप किस परीक्षा की तैयारी कर रहे हैं?')}
            </h1>
            <p>
              {t(
                'Choose an exam to try a free test. No sign-up needed.',
                'निःशुल्क टेस्ट के लिए परीक्षा चुनें। पंजीकरण की ज़रूरत नहीं है।',
              )}
            </p>
          </section>
          <div className="as-choices">
            {cards.map((c, i) => {
              const Icon = symbols[i] || BookOpen;
              return (
                <button key={c.id} className="as-choice as-panel" onClick={() => onSelect(c.id)}>
                  <span className={'as-tile ' + ['green', 'blue', 'purple', 'orange'][i]}>
                    <Icon size={26} />
                  </span>
                  <span className="as-grow">
                    {c.id === 'upsc'
                      ? t(
                          'UPSC Principal & Vice-Principal',
                          'UPSC प्रधानाचार्य एवं उप प्रधानाचार्य',
                        )
                      : c.title}
                    <small>{subtitles[i] || c.tagline}</small>
                    <span className="as-info">
                      {t(
                        c.descriptor,
                        c.id === 'uppsc'
                          ? '60–120 प्रश्न · द्विभाषी'
                          : c.descriptor
                              .replace('questions', 'प्रश्न')
                              .replace('marks', 'अंक')
                              .replace('mins', 'मिनट'),
                      )}
                    </span>
                  </span>
                  <ChevronRight size={19} />
                </button>
              );
            })}
          </div>
          <section className="as-panel">
            <h2>{t('Free UPSC mock tests', 'निःशुल्क UPSC मॉक टेस्ट')}</h2>
            <PaperList papers={sampleMocks} />
          </section>
          <LegalFooter />
        </main>
      </div>
    </div>
  );
}

interface DashboardProps {
  name?: string;
  activeTests: SavedTestState[];
  history: TestResult[];
  accuracy: number;
  questions: number;
  minutes: number;
  streak: number;
  weak?: { topic: string; accuracy: number };
  suggestions: ServerPaper[];
  quizzes: ServerPaper[];
}
export function Dashboard({
  name,
  activeTests,
  history,
  accuracy,
  questions,
  minutes,
  streak,
  weak,
  suggestions,
  quizzes,
}: DashboardProps) {
  const { t, isHindi } = useLanguage();
  const { examInfo } = useExam();
  const { isSubscribed } = useSub();
  const locale = isHindi ? 'hi-IN' : 'en-GB';
  const first = name?.trim().split(/\s+/)[0];
  const active = activeTests[0];
  const resume = (test: SavedTestState) =>
    router.push({
      pathname: '/mock-test',
      params: { testId: test.testId, resume: 'true', filename: test.filename },
    });
  const stats = [
    [Target, accuracy + '%', t('Accuracy', 'सटीकता'), 'green'],
    [Copy, questions.toLocaleString(locale), t('Questions', 'प्रश्न'), 'blue'],
    [Clock, minutes + t('m', ' मि.'), t('Study time', 'अध्ययन समय'), 'purple'],
    [Flame, streak + t(streak === 1 ? ' day' : ' days', ' दिन'), t('Streak', 'निरंतरता'), 'orange'],
  ] as const;
  return (
    <div className="as-ui as-root">
      <StudyHeader />
      <div className="as-scroll">
        <main className="as-wrap">
          <div className="as-between as-title">
            <h1>
              {history.length || active
                ? t('Welcome back', 'स्वागत है')
                : t('Welcome', 'स्वागत है')}
              {first ? ', ' + first : ''}
            </h1>
            <span>
              <CalendarDays size={18} />
              {new Date().toLocaleDateString(locale, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </span>
          </div>
          <section className="as-hero">
            <span className="as-kicker">
              {active ? t('In progress', 'जारी है') : examInfo.shortName}
            </span>
            <h2>
              {active
                ? active.testTitle || t('Mock examination', 'मॉक परीक्षा')
                : history.length
                  ? t('Ready for your next test?', 'अगले टेस्ट के लिए तैयार हैं?')
                  : t('Take your first mock test', 'अपना पहला मॉक टेस्ट दें')}
            </h2>
            {active ? (
              <p>
                <FileText size={17} />
                {t('Question ', 'प्रश्न ')}
                {active.currentQuestionIndex + 1}
                {active.totalQuestions ? t(' of ', ' / ') + active.totalQuestions : ''}
                <Clock size={17} />
                {Math.max(0, Math.ceil(active.timeRemaining / 60))}
                {t(' min left', ' मिनट शेष')}
              </p>
            ) : (
              <p>
                {t(
                  'Choose a paper and review your answers in English or Hindi.',
                  'एक पेपर चुनें और अपने उत्तर अंग्रेज़ी या हिंदी में देखें।',
                )}
              </p>
            )}
            <SpotlightTarget id="home-hero-cta">
              <button
                className="as-btn as-gold"
                onClick={() => (active ? resume(active) : router.push('/test-list'))}
              >
                <Play size={16} fill="currentColor" />
                {active ? t('Resume test', 'टेस्ट जारी रखें') : t('Browse tests', 'टेस्ट देखें')}
              </button>
            </SpotlightTarget>
          </section>
          {activeTests.length > 1 && (
            <details className="as-panel as-more">
              <summary>
                {t('Other unfinished tests', 'अन्य अधूरे टेस्ट')} ({activeTests.length - 1})
              </summary>
              {activeTests.slice(1).map((a) => (
                <button key={a.testId} className="as-row" onClick={() => resume(a)}>
                  {a.testTitle || a.testId}
                  <ChevronRight size={17} />
                </button>
              ))}
            </details>
          )}
          {history.length > 0 && (
            <section className="as-panel as-stats">
              {stats.map(([Icon, value, label, tone]) => (
                <div key={label}>
                  <span className={'as-tile ' + tone}>
                    <Icon size={25} />
                  </span>
                  <div>
                    <strong>{value}</strong>
                    <small>{label}</small>
                  </div>
                </div>
              ))}
            </section>
          )}
          <div className="as-split">
            {history.length > 0 ? (
              <section className="as-panel as-recent">
                <div className="as-between">
                  <h2>{t('Recent attempts', 'हाल के प्रयास')}</h2>
                  <button className="as-link" onClick={() => router.push('/test-history')}>
                    {t('View all', 'सभी देखें')}
                    <ChevronRight size={16} />
                  </button>
                </div>
                {history.slice(0, 4).map((a, i) => (
                  <button
                    className="as-row"
                    key={a.attemptId || a.id || i}
                    onClick={() =>
                      router.push({
                        pathname: '/test-result',
                        params: { attemptId: a.attemptId || a.id },
                      })
                    }
                  >
                    <span className="as-tile">
                      <FileText />
                    </span>
                    <span className="as-grow">
                      {a.testTitle || t('Mock test', 'मॉक टेस्ट')}
                      <small>
                        {a.date &&
                          new Date(a.date).toLocaleDateString(locale, {
                            day: 'numeric',
                            month: 'short',
                          })}
                        {a.totalQuestions
                          ? ' · ' + a.totalQuestions + t(' questions', ' प्रश्न')
                          : ''}
                      </small>
                    </span>
                    {a.accuracy != null && (
                      <span className={'as-score' + (a.accuracy < 50 ? ' low' : '')}>
                        {Math.round(a.accuracy)}%
                      </span>
                    )}
                    <ChevronRight size={17} />
                  </button>
                ))}
              </section>
            ) : (
              <section className="as-panel as-recent">
                <h2>{t('Start with a paper', 'एक पेपर से शुरू करें')}</h2>
                {suggestions.length ? (
                  <PaperList papers={suggestions} />
                ) : (
                  <button className="as-row" onClick={() => router.push('/test-list')}>
                    {examInfo.shortName}
                    <ChevronRight size={18} />
                  </button>
                )}
              </section>
            )}
            <div className="as-side">
              <section className="as-panel as-focus">
                <div className="as-kicker">
                  <Sparkles size={17} />
                  {t('Recommended practice', 'सुझाया गया अभ्यास')}
                </div>
                <h2>{weak?.topic || t('Topic practice', 'विषयवार अभ्यास')}</h2>
                <small>
                  {weak
                    ? Math.round(weak.accuracy) + t('% accuracy', '% सटीकता')
                    : t('Choose one topic for a short session.', 'छोटे अभ्यास के लिए विषय चुनें।')}
                </small>
                <button
                  className="as-btn"
                  onClick={() =>
                    router.push(
                      weak ? { pathname: '/practice', params: { topic: weak.topic } } : '/practice',
                    )
                  }
                >
                  {t('Start practice', 'अभ्यास शुरू करें')}
                </button>
              </section>
              <section className="as-panel">
                <h2>{t('Study resources', 'अध्ययन सामग्री')}</h2>
                <button className="as-row" onClick={() => router.push('/daily-notes')}>
                  <span className="as-tile blue">
                    <BookOpen />
                  </span>
                  <span className="as-grow">
                    {t('Daily notes', 'दैनिक नोट्स')}
                    <small>{t('PDFs and chapter tests', 'PDF और अध्याय टेस्ट')}</small>
                  </span>
                  <ChevronRight size={17} />
                </button>
                <button className="as-row" onClick={() => router.push('/books')}>
                  <span className="as-tile purple">
                    <LibraryBig />
                  </span>
                  <span className="as-grow">{t('Revision books', 'रिवीजन पुस्तकें')}</span>
                  <ChevronRight size={17} />
                </button>
              </section>
            </div>
          </div>
          {!!history.length && !!suggestions.length && (
            <section className="as-panel">
              <div className="as-between">
                <h2>{t('Suggested papers', 'सुझाए गए पेपर')}</h2>
                <button className="as-link" onClick={() => router.push('/test-list')}>
                  {t('Browse tests', 'टेस्ट देखें')}
                </button>
              </div>
              <PaperList papers={suggestions} />
            </section>
          )}
          <section className="as-panel">
            <h2>{t('Free practice', 'निःशुल्क अभ्यास')}</h2>
            <button
              className="as-row"
              onClick={() =>
                router.push({
                  pathname: '/mock-test',
                  params: {
                    filename: 'uppsc/uppcs_prelims_2026_gs1.json',
                    title: 'UPPCS Prelims 2026 GS Paper-I (06 Dec 2026)',
                  },
                })
              }
            >
              <span className="as-tile blue">
                <FileText />
              </span>
              <span className="as-grow">
                UPPCS Prelims 2026 · GS Paper I
                <small>{t('150 questions · Solved paper', '150 प्रश्न · हल किया पेपर')}</small>
              </span>
              <ChevronRight size={17} />
            </button>
            <PaperList papers={quizzes} quizzes />
          </section>
          {!isSubscribed && (
            <button className="as-link" onClick={() => router.push('/premium')}>
              {t('Compare study plans', 'अध्ययन प्लान देखें')}
              <ChevronRight size={16} />
            </button>
          )}
          <LegalFooter />
        </main>
      </div>
    </div>
  );
}
