import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatTopicDisplayName } from '@/utils/topic-resolver';
import { API_BASE_URL } from '@/config/api';
import { fetchWithSync } from '@/services/content-sync';

// Widened string type keeps all legacy exam IDs ('all' | 'upsc' | 'uppsc' | 'tgt' | 'pgt')
// while supporting dynamically published exams from /api/app/exams!
export type ExamTarget = 'all' | 'upsc' | 'uppsc' | 'tgt' | 'pgt' | (string & {});

export interface ExamInfo {
  id: ExamTarget;
  shortName: string;
  shortNameHi?: string;
  fullName: string;
  fullNameHi?: string;
  tagline: string;
  taglineHi?: string;
  badge: string;
  pillLabel: string;
  iconUrl?: string;
  examDate?: string | null;
  durationMinutes?: number;
  totalQuestions?: number;
  positiveMarks?: number;
  negativeMarks?: number;
  isIndividualPurchasable?: boolean;
  price?: number;
  originalPrice?: number;
  pricePaise?: number;
  mrpPaise?: number;
  subjects?: string[];
  languages?: Array<'en' | 'hi'>;
  enabled?: boolean;
  sortOrder?: number;
}

export const EXAMS: Record<string, ExamInfo> = {
  all: {
    id: 'all',
    shortName: 'All Teaching Exams',
    fullName: 'UPSC Principal, UPESSC Exam, TGT & PGT 2026',
    tagline: 'Comprehensive CBT Mocks, Solved PYQs & Topic Tests across All Vacancies',
    badge: 'ALL-ACCESS PASS 2026',
    pillLabel: 'All Exams',
  },
  upsc: {
    id: 'upsc',
    shortName: 'UPSC Principal',
    fullName: 'UPSC Principal & Vice-Principal 2026',
    tagline: 'Delhi GNCTD, KVS & NVS Principal Cadre',
    badge: 'UPSC PRINCIPAL 2026',
    pillLabel: 'UPSC Principal',
  },
  uppsc: {
    id: 'uppsc',
    shortName: 'UPESSC Exam',
    fullName: 'UPESSC Exam 2026 (Principal, Headmaster, Vice Principal, TGT & PGT)',
    tagline: 'UPESSC Principal, Headmaster, Vice Principal, TGT & PGT Recruitment 2026',
    badge: 'UPESSC EXAM 2026',
    pillLabel: 'UPESSC Exam',
  },
  tgt: {
    id: 'tgt',
    shortName: 'TGT Official Papers',
    fullName: 'TGT (Trained Graduate Teacher) Official Previous Year Papers',
    tagline: 'Official Exam Papers: Hindi, Mathematics, Science, Social Science, English, PE, Drawing',
    badge: 'TGT 2026',
    pillLabel: 'TGT Series',
    isIndividualPurchasable: true,
    price: 199,
    originalPrice: 999,
    subjects: ['Hindi', 'Mathematics', 'Science', 'Social Science', 'English', 'Sanskrit'],
  },
  pgt: {
    id: 'pgt',
    shortName: 'PGT Official Papers',
    fullName: 'PGT (Post Graduate Teacher) Official Previous Year Papers',
    tagline: 'Official Exam Papers: Commerce, Physics, Chemistry, Biology, History, Geography, Economics, English',
    badge: 'PGT 2026',
    pillLabel: 'PGT Series',
    isIndividualPurchasable: true,
    price: 199,
    originalPrice: 999,
    subjects: ['Hindi', 'Mathematics', 'Physics', 'Chemistry', 'Biology', 'History', 'Geography', 'Commerce', 'Economics', 'English'],
  },
};

const STORAGE_KEY = '@astra_exam_target';

interface ExamContextType {
  examMode: ExamTarget;
  setExamMode: (target: ExamTarget) => void;
  examInfo: ExamInfo;
  exams: ExamInfo[];
  examsMap: Record<string, ExamInfo>;
  formatTestTitle: (title: string, filename: string) => string;
}

const ExamContext = createContext<ExamContextType>({
  examMode: 'all',
  setExamMode: () => {},
  examInfo: EXAMS.all,
  exams: Object.values(EXAMS),
  examsMap: EXAMS,
  formatTestTitle: (title) => title,
});

export const useExam = () => useContext(ExamContext);

export function ExamProvider({ children }: { children: React.ReactNode }) {
  const [examMode, setExamModeState] = useState<ExamTarget>('all');
  const [examsMap, setExamsMap] = useState<Record<string, ExamInfo>>(EXAMS);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved && typeof saved === 'string') {
          setExamModeState(saved as ExamTarget);
        }
      })
      .catch(() => {});

    // Hydrate dynamic exam catalog from server with offline fallback
    fetchWithSync<{ exams: ExamInfo[] }>({
      cacheKey: 'app:exams',
      url: `${API_BASE_URL}/app/exams`,
      ttlMs: 60_000,
      validate: (d): d is { exams: ExamInfo[] } =>
        Boolean(d && typeof d === 'object' && Array.isArray(d.exams) && d.exams.length > 0),
    })
      .then(({ data }) => {
        if (!data?.exams?.length) return;
        const next: Record<string, ExamInfo> = {};
        for (const e of data.exams) {
          if (!e?.id) continue;
          next[e.id] = {
            ...EXAMS[e.id],
            ...e,
            price: e.pricePaise !== undefined ? Math.round(e.pricePaise / 100) : e.price,
            originalPrice: e.mrpPaise !== undefined ? Math.round(e.mrpPaise / 100) : e.originalPrice,
          };
        }
        if (Object.keys(next).length > 0) {
          setExamsMap(next);
        }
      })
      .catch(() => {});
  }, []);

  const setExamMode = (target: ExamTarget) => {
    setExamModeState(target);
    AsyncStorage.setItem(STORAGE_KEY, target).catch(() => {});
  };

  const exams = useMemo(
    () =>
      Object.values(examsMap).sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [examsMap]
  );

  const formatTestTitle = (title: string, filename: string): string => {
    if (!filename) {
      if (title) {
        if (examMode === 'uppsc') return title.replace(/UPSC Principal/gi, 'UPESSC Exam');
        if (examMode === 'tgt') return title.replace(/UPSC Principal/gi, 'TGT');
        if (examMode === 'pgt') return title.replace(/UPSC Principal/gi, 'PGT');
        if (examMode === 'all') return title;
      }
      return title || examsMap[examMode]?.shortName || 'Exam Test';
    }

    if (filename.includes('tgt_pgt/') || filename.includes('tgt/') || filename.includes('pgt/')) {
      return formatTopicDisplayName(filename.replace(/^.*\//, '').replace(/\.json$/i, ''));
    }

    if (filename.includes('full_mocks/')) {
      const match = filename.match(/mock_test_(\d+)\.json/i);
      const num = match ? parseInt(match[1], 10) : 1;
      const padded = num < 10 ? `0${num}` : `${num}`;

      if (examMode === 'uppsc') return `UPESSC Exam Full Mock Test ${padded} • Complete CBT Exam`;
      if (examMode === 'tgt') return `TGT Comprehensive Test ${padded} • Official Paper`;
      if (examMode === 'pgt') return `PGT Comprehensive Test ${padded} • Official Paper`;
      if (examMode === 'all') return `UPSC & UP Principal Full Mock ${padded} • Complete CBT Exam`;
      return `${examsMap[examMode]?.shortName || 'UPSC Principal'} Full Mock Test ${padded} • Complete CBT Exam`;
    }

    if (filename.includes('topic_wise/')) {
      const base = filename.replace('topic_wise/', '').replace('.json', '');
      const match = base.match(/^(.+?)_test_(\d+)$/i);
      if (match) {
        const cleanName = formatTopicDisplayName(match[1]);
        const partNum = parseInt(match[2], 10);
        const paddedPart = partNum < 10 ? `0${partNum}` : `${partNum}`;
        if (examMode === 'uppsc') return `${cleanName} • UPESSC Set ${paddedPart}`;
        if (examMode === 'tgt') return `${cleanName} • TGT Practice Set ${paddedPart}`;
        if (examMode === 'pgt') return `${cleanName} • PGT Practice Set ${paddedPart}`;
        return `${cleanName} • Practice Set ${paddedPart}`;
      }
      return formatTopicDisplayName(base);
    }

    return title || formatTopicDisplayName(filename.replace(/\.json$/i, ''));
  };

  return (
    <ExamContext.Provider
      value={{
        examMode,
        setExamMode,
        examInfo: examsMap[examMode] || examsMap.all || EXAMS.all,
        exams,
        examsMap,
        formatTestTitle,
      }}
    >
      {children}
    </ExamContext.Provider>
  );
}
