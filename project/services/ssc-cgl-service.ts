/**
 * SSC CGL Mock Test Service
 * Loads and manages SSC CGL test papers with AI-generated answers
 */

import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { extractTestTopicAndSubject, resolveQuestionTopic, formatCleanTestTitle, formatTopicDisplayName } from '@/utils/topic-resolver';
import { getPaperAuthHeaders } from './guest-session-service';

export class PaperAccessError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'PaperAccessError';
    this.status = status;
    this.code = code;
  }
}

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://astra-backend.eryzalabs.cloud/api';

export interface SSCCGLOption {
  prompt: string;
  value: string;
}

export interface SSCCGLQuestionLanguage {
  value: string;
  options: SSCCGLOption[];
  Range?: {
    start: string;
    end: string;
  };
}

export interface SSCCGLQuestionAI {
  question_id: string;
  correct_answer: string;
  explanation: string;
  key_concepts: string[];
}

export interface SSCCGLQuestion {
  _id: string;
  type: string;
  posMarks: number;
  negMarks: number;
  en: SSCCGLQuestionLanguage;
  hn?: SSCCGLQuestionLanguage;
  te?: SSCCGLQuestionLanguage;
  ai_generated?: {
    english: SSCCGLQuestionAI;
    hindi: SSCCGLQuestionAI;
  };
}

export interface SSCCGLSection {
  _id: string;
  title: string;
  qCount: number;
  time: number;
  questions: SSCCGLQuestion[];
}

export interface SSCCGLPaper {
  _id: string;
  title: string;
  course: string;
  duration: number;
  sections: SSCCGLSection[];
}

export interface SSCCGLPaperWithAnswers {
  test_id: string;
  test_name: string;
  generated_at: string;
  sections: Array<{
    section_name: string;
    questions: Array<{
      question_id: string;
      original_question: string;
      options: SSCCGLOption[];
      ai_generated: {
        english: SSCCGLQuestionAI;
        hindi: SSCCGLQuestionAI;
      };
    }>;
  }>;
}

export interface ParsedMockTest {
  id: string;
  title: string;
  examType: string;
  duration: number; // in seconds
  totalQuestions: number;
  totalMarks: number;
  sections: ParsedSection[];
  metadata: {
    year?: number;
    shift?: string;
    date?: string;
  };
}

export interface ParsedSection {
  id: string;
  title: string;
  questionCount: number;
  questions: ParsedQuestion[];
}

export interface ParsedQuestion {
  id: string;
  sectionId: string;
  questionText: string; // HTML content
  options: string[]; // Array of option values
  questionTextHindi?: string; // ADDED
  optionsHindi?: string[]; // ADDED
  correctAnswerIndex: number; // 0-based index
  correctAnswerText: string;
  explanation: {
    english: string;
    hindi?: string;
  };
  keyConcepts: string[];
  topic?: string;
  subject?: string;
  marks: {
    positive: number;
    negative: number;
  };
  metadata?: {
    language?: string;
    topic?: string;
    subject?: string;
  };
}

export interface UserAnswer {
  questionId: string;
  selectedOption: number; // 0-based index
  timeTaken: number; // in seconds
  isCorrect: boolean;
  marksAwarded: number;
}

export interface TestAttempt {
  id?: string;
  testId: string;
  userId: string;
  startTime: Date;
  endTime?: Date;
  answers: UserAnswer[];
  currentQuestionIndex: number;
  status: 'not_started' | 'in_progress' | 'completed' | 'submitted';
  score: number;
  totalMarks: number;
  accuracy: number;
}

export interface TestAnalytics {
  testId: string;
  attemptId: string;
  overallScore: number;
  totalMarks: number;
  accuracy: number;
  timeTaken: number;
  sectionAnalytics: SectionAnalytics[];
  strengthAreas: string[];
  weaknessAreas: string[];
  recommendations: string[];
  percentile?: number;
  answers?: UserAnswer[];
}

export interface SectionAnalytics {
  sectionId: string;
  sectionTitle: string;
  attempted: number;
  correct: number;
  incorrect: number;
  skipped: number;
  accuracy: number;
  score: number;
  maxScore: number;
  timeTaken: number;
  averageTimePerQuestion: number;
}

class SSCCGLService {
  private papers: Map<string, ParsedMockTest> = new Map();
  private attempts: Map<string, TestAttempt> = new Map();
  private parsedTests: Map<string, ParsedMockTest> = new Map(); // For testseries tests

  getInstance(): SSCCGLService {
    return this;
  }

  private cachedPapersList: any[] | null = null;
  private cachedPapersListAt = 0;
  private inFlightPapersList: Promise<any[]> | null = null;

  /**
   * Fetch list of available papers from server (cached for 5 mins + deduplicated)
   */
  async fetchPapersList(): Promise<any[]> {
    const now = Date.now();
    if (this.cachedPapersList && now - this.cachedPapersListAt < 5 * 60 * 1000) {
      return this.cachedPapersList;
    }
    if (this.inFlightPapersList) {
      return this.inFlightPapersList;
    }

    this.inFlightPapersList = (async () => {
      let serverPapers: any[] = [];
      const endpoints = [
        API_URL ? `${API_URL}/papers` : null,
        'https://astra-backend.eryzalabs.cloud/api/papers',
      ].filter(Boolean) as string[];
      const uniqueEndpoints = Array.from(new Set(endpoints));

      for (const url of uniqueEndpoints) {
        try {
          const response = await fetch(url);
          if (response.ok) {
            const data = await response.json();
            if (Array.isArray(data) && data.length > 0) {
              serverPapers = data;
              break;
            }
          }
        } catch (e) {
          // try next endpoint
        }
      }

      let combined: any[];
      try {
        const { INITIAL_PAPERS_CATALOG } = require('./paper-service');
        const existingIds = new Set(serverPapers.map((p: any) => p.id || p.filename));
        const additional = (INITIAL_PAPERS_CATALOG || []).filter((p: any) => !existingIds.has(p.id || p.filename));
        combined = [...serverPapers, ...additional];
        if (combined.length === 0) combined = INITIAL_PAPERS_CATALOG || [];
      } catch (error) {
        combined = serverPapers.length > 0 ? serverPapers : [];
      }

      if (combined.length > 0) {
        this.cachedPapersList = combined;
        this.cachedPapersListAt = Date.now();
      }
      return combined;
    })().finally(() => {
      this.inFlightPapersList = null;
    });

    return this.inFlightPapersList;
  }

  /**
   * Fetch paper content from server
   */
  async fetchPaper(filename: string): Promise<ParsedMockTest> {
    const cleanFilename = filename.startsWith('/') ? filename.slice(1) : filename;
    const headers = await getPaperAuthHeaders();

    // Strictly fetch from authenticated/session-gated API endpoints (never static public JSONs)
    const endpoints = [
      API_URL ? `${API_URL}/papers/${cleanFilename}` : null,
      API_URL ? `${API_URL}/papers/find/${encodeURIComponent(cleanFilename)}` : null,
      `https://astra-backend.eryzalabs.cloud/api/papers/${cleanFilename}`,
      `https://astra-backend.eryzalabs.cloud/api/papers/find/${encodeURIComponent(cleanFilename)}`,
    ].filter(Boolean) as string[];

    for (const url of Array.from(new Set(endpoints))) {
      try {
        const response = await fetch(url, { headers });
        if (response.status === 401 || response.status === 403) {
          const errBody = await response.json().catch(() => ({}));
          throw new PaperAccessError(
            errBody.error || 'Subscription or free test quota required',
            response.status,
            errBody.code || 'SUBSCRIPTION_REQUIRED'
          );
        }
        if (response.ok) {
          const paperData = await response.json();
          if (paperData && (Array.isArray(paperData.questions) || Array.isArray(paperData.sections))) {
            return this.loadPaper(paperData, undefined, cleanFilename);
          }
        }
      } catch (e) {
        if (e instanceof PaperAccessError) throw e;
        // continue to next endpoint
      }
    }

    // Never fabricate placeholder questions if a paper fails to load
    throw new Error(`Failed to fetch paper content for ${cleanFilename}`);
  }

  /**
   * Fetch custom test topics with metadata
   */
  async fetchCustomTopics(): Promise<{ topics: any[]; categories: string[]; totalTopics: number; totalQuestions: number }> {
    const response = await fetch(`${API_URL}/papers/custom/topics`);
    if (!response.ok) throw new Error(`Failed to fetch topics: ${response.status}`);
    return response.json();
  }

  /**
   * Create custom mock test
   */
  async createCustomTest(params: {
    topics: string[];
    questionCount: number;
    durationMinutes: number;
    title?: string;
  }): Promise<{ success: boolean; testId: string; filename: string; paper: any }> {
    const authHeaders = await getPaperAuthHeaders();
    const response = await fetch(`${API_URL}/papers/custom/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(params),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || `Failed to create test: ${response.status}`);
    }
    return response.json();
  }

  /**
   * Submit test answers to the server for authoritative grading & explanations
   */
  async submitPaperToServer(params: {
    filename?: string;
    testId?: string;
    attemptId?: string;
    answers: Array<{ questionId: string; selectedOption: number | null; timeTaken?: number }>;
    timeTakenSeconds?: number;
  }): Promise<any | null> {
    try {
      const authHeaders = await getPaperAuthHeaders();
      const response = await fetch(`${API_URL}/papers/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(params),
      });
      if (!response.ok) return null;
      return await response.json();
    } catch {
      return null;
    }
  }

  async checkSingleAnswer(params: {
    filename?: string;
    testId?: string;
    questionId: string;
    selectedOption: number;
  }): Promise<{
    correctAnswerIndex: number;
    correctAnswerText?: string;
    isCorrect: boolean;
    explanation?: { english?: string; hindi?: string };
  } | null> {
    try {
      const authHeaders = await getPaperAuthHeaders();
      const response = await fetch(`${API_URL}/papers/check-answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(params),
      });
      if (!response.ok) return null;
      return await response.json();
    } catch {
      return null;
    }
  }

  /**
   * Fetch paper content from server by identifier (UUID testId or filename)
   */
  async fetchPaperById(identifier: string): Promise<ParsedMockTest | null> {
    try {
      const headers = await getPaperAuthHeaders();
      const response = await fetch(`${API_URL}/papers/find/${encodeURIComponent(identifier)}`, { headers });
      if (response.status === 401 || response.status === 403) {
        const errBody = await response.json().catch(() => ({}));
        throw new PaperAccessError(
          errBody.error || 'Subscription or free test quota required',
          response.status,
          errBody.code || 'SUBSCRIPTION_REQUIRED'
        );
      }
      if (!response.ok) return null;
      const paperData = await response.json();
      return this.loadPaper(paperData, undefined);
    } catch (e) {
      if (e instanceof PaperAccessError) throw e;
      console.warn('fetchPaperById failed:', e);
      return null;
    }
  }

  /**
   * Load a single SSC CGL paper from JSON
   */
  async loadPaper(paperData: any, answersData?: any, filename?: string): Promise<ParsedMockTest> {
    const paper = paperData.data || paperData;
    
    // Fallbacks for the new schema
    let examPrefix = 'UPSC & UP Principal';
    try {
      const savedTarget = await AsyncStorage.getItem('@astra_exam_target');
      if (savedTarget === 'uppsc') examPrefix = 'UP Principal';
      else if (savedTarget === 'upsc') examPrefix = 'UPSC Principal';
    } catch {}

    let testName = paper.test_name || paper.title || `${examPrefix} Mock Test`;
    const effectiveFilename = filename || (paper as any).filename || '';
    if (effectiveFilename.includes('full_mocks/')) {
      const match = effectiveFilename.match(/mock_test_(\d+)\.json/);
      if (match) {
        const num = parseInt(match[1], 10);
        const padded = num < 10 ? `0${num}` : `${num}`;
        testName = `${examPrefix} Full Mock Test ${padded} • Complete CBT Exam`;
      }
    } else if (effectiveFilename.includes('topic_wise/') || paper.type === 'topic_wise' || testName.includes('Topic Test:')) {
      testName = formatCleanTestTitle(testName, effectiveFilename);
    }
    const testId = paper.test_id || paper.id || paper._id || 'unknown_id';
    
    const isTopicWise = (filename && filename.includes('topic_wise')) || 
                        (paper.type === 'topic_wise') ||
                        (testName && testName.toLowerCase().includes('topic')) ||
                        effectiveFilename.includes('topic_wise');

    const isDsssbOrTgtPgt = effectiveFilename.includes('tgt_pgt') || 
                            effectiveFilename.includes('dsssb') || 
                            (paper.exam && paper.exam.toLowerCase().includes('dsssb'));

    const marksScheme = isTopicWise
      ? { positive: 2.0, negative: 0.67 }
      : isDsssbOrTgtPgt
      ? { positive: 1.0, negative: 0.25 }
      : { positive: 2.5, negative: 0.833 };

    // Support both multi-section structures (e.g. DSSSB 10/15 sections) and flat question arrays
    let sections: ParsedSection[] = [];
    let parsedQuestions: ParsedQuestion[] = [];

    const hasValidSections = Array.isArray(paper.sections) && 
      paper.sections.length > 0 && 
      paper.sections.some((s: any) => Array.isArray(s.questions) && s.questions.length > 0);

    if (hasValidSections) {
      sections = paper.sections.map((s: any, idx: number) => {
        const sId = s.id || s._id || `section_${idx + 1}`;
        const sTitle = s.title || s.name || `Section ${idx + 1}`;
        const sQuestions = (s.questions || []).map((q: any) => this.parseQuestion(q, sId, marksScheme));
        return {
          id: sId,
          title: sTitle,
          questionCount: sQuestions.length,
          questions: sQuestions,
        };
      });
      parsedQuestions = sections.flatMap((s) => s.questions);
    } else {
      let rawQuestions: any[] = [];
      if (Array.isArray(paper.questions) && paper.questions.length > 0) {
        rawQuestions = paper.questions;
      } else if (Array.isArray(paper.sections) && paper.sections.length > 0) {
        rawQuestions = paper.sections.flatMap((s: any) => s.questions || []);
      }
      
      parsedQuestions = rawQuestions.map((q: any) => this.parseQuestion(q, 'main', marksScheme));

      const isTopicWiseFallback = (filename && filename.includes('topic_wise')) || 
                                  (paper.type === 'topic_wise') ||
                                  (testName && testName.toLowerCase().includes('topic')) ||
                                  (parsedQuestions.length <= 30 && paper.type !== 'full_mock');

      const resolvedTopic = extractTestTopicAndSubject({
        testTitle: testName,
        filename: effectiveFilename,
      });

      const sectionTitle = isTopicWiseFallback 
        ? resolvedTopic.topic 
        : (paper.type === 'full_mock' || effectiveFilename.includes('full_mock') ? 'Full Mock CBT' : (paper.subject || 'General'));

      sections = [{
        id: 'main',
        title: sectionTitle,
        questionCount: parsedQuestions.length,
        questions: parsedQuestions,
      }];
    }

    const totalQuestions = parsedQuestions.length;

    const defaultDuration = isTopicWise ? 1200 : 7200; // 20 mins for topic tests, 2 hours for full mocks
    const defaultMarks = isTopicWise ? totalQuestions * 2.0 : isDsssbOrTgtPgt ? totalQuestions * 1.0 : totalQuestions * 2.5;

    let finalDuration = defaultDuration;
    if (paper.duration_minutes) {
      finalDuration = paper.duration_minutes * 60;
    } else if (paper.duration && (!isTopicWise || paper.duration <= 1800)) {
      finalDuration = paper.duration <= 300 ? paper.duration * 60 : paper.duration;
    } else {
      finalDuration = defaultDuration;
    }

    const mockTest: ParsedMockTest = {
      id: testId,
      title: testName,
      examType: paper.exam ? `${paper.exam.toUpperCase()} Series` : 'UPSC Principal',
      duration: finalDuration,
      totalQuestions,
      totalMarks: isTopicWise ? (paper.totalMarks || defaultMarks) : (paper.total_marks || paper.totalMarks || defaultMarks),
      sections,
      metadata: this.extractMetadata(testName),
    };
    (mockTest as any).filename = filename || (paper as any).filename;

    // Only cache if the paper actually has questions, preventing empty metadata stubs from poisoning memory
    if (parsedQuestions.length > 0) {
      this.papers.set(mockTest.id, mockTest);
      if (filename) {
        this.papers.set(filename, mockTest);
      }
    }
    return mockTest;
  }

  /**
   * Process content to handle HTML entities, images, and LaTeX
   */
  private processContent(content: string): string {
    if (!content) return '';

    let decoded = content;

    // 0. Handle double encoding if present (e.g. &amp;quot;)
    decoded = decoded.replace(/&amp;/g, '&');

    // 1. Decode common HTML entities
    decoded = decoded
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/&lsquo;/g, "‘")
      .replace(/&rsquo;/g, "’")
      .replace(/&ldquo;/g, "“")
      .replace(/&rdquo;/g, "”");

    // 2. Fix protocol-relative URLs in images (handle both " and ' quotes)
    // Matches src="//..." or src='//...'
    decoded = decoded.replace(/src=(["'])\/\//g, 'src=$1https://');

    // 3. Cleanup encoded quotes in attributes if any remain
    decoded = decoded.replace(/\\"/g, '"');
    
    // 4. Handle LaTeX/Math
    // Pattern: \( ... \) or \[ ... \]
    decoded = decoded.replace(/\\(\[|\()(.*?)\\(\]|\))/g, (match, open, latex, close) => {
        const encoded = encodeURIComponent(latex.trim());
        return `<img src="https://latex.codecogs.com/png.latex?${encoded}" style="height: 18px; vertical-align: middle; max-width: 100%;" />`;
    });
    
    // Pattern: $$ ... $$ (Display math)
    decoded = decoded.replace(/\$\$(.*?)\$\$/g, (match, latex) => {
        const encoded = encodeURIComponent(latex.trim());
        return `<div style="text-align: center; margin: 10px 0;"><img src="https://latex.codecogs.com/png.latex?${encoded}" style="height: 24px; max-width: 100%;" /></div>`;
    });

    return decoded;
  }

  /**
   * Parse a single question
   */
  private parseQuestion(
    question: any,
    sectionId: string,
    defaultMarksScheme?: { positive: number; negative: number }
  ): ParsedQuestion {
    // 1. Extract raw options (handles both UPSC array of strings and TGT/PGT object options)
    let rawOptionsEn: string[] = [];
    if (Array.isArray(question.options_english)) {
      rawOptionsEn = question.options_english;
    } else if (question.en && Array.isArray(question.en.options)) {
      rawOptionsEn = question.en.options.map((opt: any) => typeof opt === 'string' ? opt : (opt.prompt || opt.value || ''));
    } else if (Array.isArray(question.options)) {
      rawOptionsEn = question.options.map((opt: any) => typeof opt === 'string' ? opt : (opt.prompt || opt.text || opt.value || ''));
    }

    let rawOptionsHi: string[] = [];
    if (Array.isArray(question.options_hindi)) {
      rawOptionsHi = question.options_hindi;
    } else if (question.hi && Array.isArray(question.hi.options)) {
      rawOptionsHi = question.hi.options.map((opt: any) => typeof opt === 'string' ? opt : (opt.prompt || opt.value || ''));
    }

    const options = rawOptionsEn.map((opt: string) => this.processContent(opt));
    const optionsHindi = rawOptionsHi.map((opt: string) => this.processContent(opt));

    // 2. Extract correct answer index
    let rawCorrect = question.correct_answer;
    if (rawCorrect === undefined && question.ai_generated?.english?.correct_answer) {
      rawCorrect = question.ai_generated.english.correct_answer;
    }
    if (rawCorrect === undefined && question.correct_option) {
      rawCorrect = question.correct_option;
    }

    let correctAnswerIndex = -1;
    if (typeof rawCorrect === 'string') {
      const labels = ['a', 'b', 'c', 'd'];
      correctAnswerIndex = labels.indexOf(rawCorrect.toLowerCase().trim());
      if (correctAnswerIndex === -1) {
        const num = parseInt(rawCorrect, 10);
        if (!isNaN(num) && num >= 1 && num <= 4) correctAnswerIndex = num - 1;
      }
    } else if (typeof rawCorrect === 'number') {
      correctAnswerIndex = rawCorrect >= 1 && rawCorrect <= 4 ? rawCorrect - 1 : rawCorrect;
    }

    const correctAnswerText =
      correctAnswerIndex >= 0
        ? options[correctAnswerIndex] || (optionsHindi && optionsHindi[correctAnswerIndex]) || ''
        : '';

    // 3. Extract question text
    let qTextEn = question.question_english || '';
    if (!qTextEn && question.en?.value) qTextEn = question.en.value;
    if (!qTextEn && typeof question.question === 'string') qTextEn = question.question;

    let qTextHi = question.question_hindi || '';
    if (!qTextHi && question.hi?.value) qTextHi = question.hi.value;

    // For single-language Hindi questions, ensure text is available in both slots
    if (!qTextEn && qTextHi) qTextEn = qTextHi;
    if (qTextEn && !qTextHi && /[\u0900-\u097F]/.test(qTextEn)) {
      qTextHi = qTextEn;
    }

    // 4. Extract explanations
    let explEn = question.explanation_english;
    if (!explEn && question.ai_generated?.english?.explanation) explEn = question.ai_generated.english.explanation;
    if (!explEn && typeof question.explanation === 'string') explEn = question.explanation;

    let explHi = question.explanation_hindi;
    if (!explHi && question.ai_generated?.hindi?.explanation) explHi = question.ai_generated.hindi.explanation;

    // 5. Extract key concepts
    let keyConcepts = question.key_facts || [];
    if (!keyConcepts.length && question.ai_generated?.english?.key_concepts) {
      keyConcepts = question.ai_generated.english.key_concepts;
    }

    // 6. Extract clean syllabus topic and subject
    const resolvedTopic = resolveQuestionTopic(question, sectionId);
    const resolvedSubject = question.subject || question.metadata?.subject || '';

    return {
      id: question._id || question.id || String(Math.random()),
      sectionId,
      questionText: this.processContent(qTextEn),
      options,
      questionTextHindi: this.processContent(qTextHi),
      optionsHindi,
      correctAnswerIndex,
      correctAnswerText,
      explanation: {
        english: this.processContent(explEn || 'No explanation available'),
        hindi: this.processContent(explHi || ''),
      },
      keyConcepts,
      topic: resolvedTopic,
      subject: resolvedSubject,
      marks: {
        positive:
          question.posMarks !== undefined && question.posMarks !== null && Number.isFinite(Number(question.posMarks))
            ? Number(question.posMarks)
            : (defaultMarksScheme?.positive ?? 2.5),
        negative:
          question.negMarks !== undefined && question.negMarks !== null && Number.isFinite(Number(question.negMarks))
            ? Number(question.negMarks)
            : (defaultMarksScheme?.negative ?? 0.833), // preserve explicit 0 negative marking
      },
      metadata: {
        language: question.language || 'en',
        topic: resolvedTopic,
        subject: resolvedSubject,
      },
    };
  }

  /**
   * Extract metadata from paper title
   */
  private extractMetadata(title: string): { year?: number; shift?: string; date?: string } {
    const yearMatch = title.match(/(\d{4})/);
    const shiftMatch = title.match(/Shift (\d+)/i);
    const dateMatch = title.match(/(\d{1,2}\s+\w+\s+\d{4})/);

    return {
      year: yearMatch ? parseInt(yearMatch[1]) : undefined,
      shift: shiftMatch ? shiftMatch[1] : undefined,
      date: dateMatch ? dateMatch[1] : undefined,
    };
  }

  /**
   * Get all loaded papers
   */
  getAllPapers(): ParsedMockTest[] {
    return Array.from(this.papers.values());
  }

  /**
   * Get paper by ID
   */
  getPaper(paperId: string): ParsedMockTest | undefined {
    // Check both regular papers and testseries tests
    const paper = this.papers.get(paperId) || this.parsedTests.get(paperId);
    console.log('[SSCCGLService] getPaper:', paperId, 'Found:', !!paper, 
      'Available tests:', Array.from(this.parsedTests.keys()));
    return paper;
  }

  /**
   * Cache a graded paper (with answers & explanations merged) in memory + persistent storage
   * so the results/solutions screen works offline, across page reloads, and without re-consuming quota.
   */
  async cacheGradedPaper(paper: ParsedMockTest, filename?: string): Promise<void> {
    if (!paper) return;
    if (paper.id) {
      this.papers.set(paper.id, paper);
      this.parsedTests.set(paper.id, paper);
    }
    if (filename) {
      this.papers.set(filename, paper);
      this.parsedTests.set(filename, paper);
    }
    const serialized = JSON.stringify(paper);
    const keys = [
      paper.id ? `@astra_graded_paper_${paper.id}` : null,
      filename ? `@astra_graded_paper_${filename}` : null,
    ].filter(Boolean) as string[];
    for (const k of keys) {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(k, serialized);
        } catch {}
      }
      try {
        await AsyncStorage.setItem(k, serialized);
      } catch {}
    }
  }

  async getCachedGradedPaper(testId?: string, filename?: string): Promise<ParsedMockTest | null> {
    const inMem =
      (testId ? this.getPaper(testId) : undefined) ||
      (filename ? this.getPaper(filename) : undefined);
    if (inMem) return inMem;

    const keys = [
      testId ? `@astra_graded_paper_${testId}` : null,
      filename ? `@astra_graded_paper_${filename}` : null,
    ].filter(Boolean) as string[];

    for (const k of keys) {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const raw = window.localStorage.getItem(k);
          if (raw) {
            const parsed = JSON.parse(raw) as ParsedMockTest;
            if (parsed?.sections) {
              if (testId) this.papers.set(testId, parsed);
              if (filename) this.papers.set(filename, parsed);
              return parsed;
            }
          }
        } catch {}
      }
      try {
        const raw = await AsyncStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw) as ParsedMockTest;
          if (parsed?.sections) {
            if (testId) this.papers.set(testId, parsed);
            if (filename) this.papers.set(filename, parsed);
            return parsed;
          }
        }
      } catch {}
    }
    return null;
  }

  /**
   * Start a new test attempt
   */
  startTestAttempt(testId: string, userId: string): TestAttempt & { id: string } {
    const now = Date.now();
    const attemptId = `${testId}_${userId}_${now}`;
    const attempt: TestAttempt & { id: string } = {
      id: attemptId,
      testId,
      userId,
      startTime: new Date(now),
      answers: [],
      currentQuestionIndex: 0,
      status: 'in_progress',
      score: 0,
      totalMarks: 0,
      accuracy: 0,
    };

    this.attempts.set(attemptId, attempt);
    return attempt;
  }

  startTest(testId: string, userId: string): TestAttempt & { id: string } {
    return this.startTestAttempt(testId, userId);
  }

  /**
   * Resume a test attempt from saved state
   */
  resumeTestAttempt(attemptId: string, savedAttempt: TestAttempt) {
      this.attempts.set(attemptId, savedAttempt);
  }

  /**
   * Record an answer
   */
  recordAnswer(
    attemptId: string,
    questionId: string,
    selectedOption: number,
    timeTaken: number,
    question: ParsedQuestion
  ): void {
    let attempt = this.attempts.get(attemptId);
    if (!attempt) {
      // Fallback matching: match key exactly or by testId prefix
      for (const [id, a] of this.attempts.entries()) {
        if (id === attemptId || (a.testId && attemptId.startsWith(a.testId))) {
          attempt = a;
          break;
        }
      }
    }
    if (!attempt) {
      console.warn('[SSCCGLService] recordAnswer: attempt not found for id', attemptId);
      return;
    }

    const isCorrect = selectedOption === question.correctAnswerIndex;
    const marksAwarded = isCorrect ? question.marks.positive : -question.marks.negative;

    const answer: UserAnswer = {
      questionId,
      selectedOption,
      timeTaken,
      isCorrect,
      marksAwarded,
    };

    // Remove existing answer for this question if any
    attempt.answers = attempt.answers.filter((a) => a.questionId !== questionId);
    attempt.answers.push(answer);
  }

  getAnalytics(attemptId: string): TestAnalytics | null {
    return this.submitTest(attemptId);
  }

  /**
   * Submit test and calculate results
   */
  submitTest(attemptId: string): TestAnalytics | null {
    let attempt = this.attempts.get(attemptId);
    if (!attempt) {
      for (const [id, a] of this.attempts.entries()) {
        if (id === attemptId || (a.testId && attemptId.startsWith(a.testId))) {
          attempt = a;
          break;
        }
      }
    }
    if (!attempt) return null;

    if (attempt.status !== 'submitted') {
      attempt.endTime = new Date();
      attempt.status = 'submitted';
    }
    const endTime = attempt.endTime || new Date();

    let paper = this.papers.get(attempt.testId) || this.parsedTests.get(attempt.testId);
    if (!paper) {
      for (const [key, p] of this.papers.entries()) {
        if (key.includes(attempt.testId) || attempt.testId.includes(key)) {
          paper = p;
          break;
        }
      }
    }
    if (!paper) return null;

    // Calculate overall score
    const score = attempt.answers.reduce((sum, ans) => sum + ans.marksAwarded, 0);
    const correctAnswers = attempt.answers.filter((a) => a.isCorrect).length;
    const attemptedQuestions = attempt.answers.length;
    const accuracy = attemptedQuestions > 0 ? (correctAnswers / attemptedQuestions) * 100 : 0;
    const timeTaken = Math.round((endTime.getTime() - attempt.startTime.getTime()) / 1000);

    attempt.score = score;
    attempt.totalMarks = paper.totalMarks;
    attempt.accuracy = accuracy;

    // Calculate section-wise analytics
    const sectionAnalytics = this.calculateSectionAnalytics(paper, attempt);

    // Identify strengths and weaknesses
    const { strengthAreas, weaknessAreas } = this.identifyStrengthsWeaknesses(sectionAnalytics, paper, attempt);

    // Generate recommendations
    const recommendations = this.generateRecommendations(sectionAnalytics, weaknessAreas);

    return {
      testId: attempt.testId,
      attemptId,
      overallScore: score,
      totalMarks: paper.totalMarks,
      accuracy,
      timeTaken,
      sectionAnalytics,
      strengthAreas,
      weaknessAreas,
      recommendations,
      answers: attempt.answers,
    };
  }

  /**
   * Calculate section-wise analytics
   */
  private calculateSectionAnalytics(paper: ParsedMockTest, attempt: TestAttempt): SectionAnalytics[] {
    return paper.sections.map((section) => {
      const sectionQuestionIds = new Set(section.questions.map((q) => q.id));
      const sectionAnswers = attempt.answers.filter((a) => sectionQuestionIds.has(a.questionId));

      const attempted = sectionAnswers.length;
      const correct = sectionAnswers.filter((a) => a.isCorrect).length;
      const incorrect = sectionAnswers.filter((a) => !a.isCorrect).length;
      const skipped = section.questionCount - attempted;
      const accuracy = attempted > 0 ? (correct / attempted) * 100 : 0;
      const score = sectionAnswers.reduce((sum, a) => sum + a.marksAwarded, 0);
      const maxScore = section.questions.reduce((sum, q) => sum + q.marks.positive, 0);
      const timeTaken = sectionAnswers.reduce((sum, a) => sum + a.timeTaken, 0);
      const averageTimePerQuestion = attempted > 0 ? timeTaken / attempted : 0;

      return {
        sectionId: section.id,
        sectionTitle: section.title,
        attempted,
        correct,
        incorrect,
        skipped,
        accuracy,
        score,
        maxScore,
        timeTaken,
        averageTimePerQuestion,
      };
    });
  }

  /**
   * Identify strength and weakness areas
   */
  private identifyStrengthsWeaknesses(
    sectionAnalytics: SectionAnalytics[],
    paper?: ParsedMockTest,
    attempt?: TestAttempt
  ): { strengthAreas: string[]; weaknessAreas: string[] } {
    const strengthAreas: string[] = [];
    const weaknessAreas: string[] = [];

    sectionAnalytics.forEach((section) => {
      if (
        section.sectionTitle &&
        section.sectionTitle !== 'main' &&
        section.sectionTitle !== 'Full Mock CBT'
      ) {
        if (section.accuracy >= 70) {
          strengthAreas.push(section.sectionTitle);
        } else if (section.accuracy < 50) {
          weaknessAreas.push(section.sectionTitle);
        }
      }
    });

    // Also compute topic-level breakdown for full mocks
    if (paper && attempt && Array.isArray(attempt.answers)) {
      const answersMap = new Map(attempt.answers.map((a) => [a.questionId, a]));
      const topicStats: Record<string, { total: number; correct: number }> = {};
      const allQs = paper.sections.flatMap((s) => s.questions);

      allQs.forEach((q) => {
        const top = resolveQuestionTopic(q, q.sectionId, paper.title);
        if (!topicStats[top]) topicStats[top] = { total: 0, correct: 0 };
        topicStats[top].total++;
        const ans = answersMap.get(q.id);
        if (ans?.isCorrect) {
          topicStats[top].correct++;
        }
      });

      Object.entries(topicStats).forEach(([top, stats]) => {
        if (stats.total >= 2) {
          const acc = (stats.correct / stats.total) * 100;
          if (acc >= 70 && !strengthAreas.includes(top)) {
            strengthAreas.push(top);
          } else if (acc < 50 && !weaknessAreas.includes(top)) {
            weaknessAreas.push(top);
          }
        }
      });
    }

    return { strengthAreas, weaknessAreas };
  }

  /**
   * Generate recommendations based on performance
   */
  private generateRecommendations(
    sectionAnalytics: SectionAnalytics[],
    weaknessAreas: string[]
  ): string[] {
    const recommendations: string[] = [];

    // Check for low accuracy sections
    const lowAccuracySections = sectionAnalytics.filter((s) => s.accuracy < 60);
    if (lowAccuracySections.length > 0) {
      recommendations.push(
        `Focus on improving: ${lowAccuracySections.map((s) => s.sectionTitle).join(', ')}`
      );
    }

    // Check for time management
    const slowSections = sectionAnalytics.filter((s) => s.averageTimePerQuestion > 90);
    if (slowSections.length > 0) {
      recommendations.push(
        `Work on speed for: ${slowSections.map((s) => s.sectionTitle).join(', ')}`
      );
    }

    // Check for skipped questions
    const highSkipSections = sectionAnalytics.filter((s) => {
      const totalSectionQuestions = s.attempted + s.skipped;
      return totalSectionQuestions > 0 && s.skipped > totalSectionQuestions * 0.2;
    });
    if (highSkipSections.length > 0) {
      recommendations.push(
        `Attempt more questions in: ${highSkipSections.map((s) => s.sectionTitle).join(', ')}`
      );
    }

    // General recommendations
    if (recommendations.length === 0) {
      recommendations.push('Great performance! Keep practicing to maintain consistency.');
    }

    return recommendations;
  }

  /**
   * Get attempt by ID
   */
  getAttempt(attemptId: string): TestAttempt | undefined {
    return this.attempts.get(attemptId);
  }

  /**
   * Store a paper in memory for immediate use (for testseries tests)
   */
  async storePaperInMemory(testData: any): Promise<void> {
    const parsed = await this.loadPaper(testData, undefined);
    console.log('[SSCCGLService] Storing test with ID:', parsed.id, 'Title:', parsed.title);
    this.parsedTests.set(parsed.id, parsed);
  }
}

const instance = new SSCCGLService();
export { instance as SSCCGLService };
export default instance;
