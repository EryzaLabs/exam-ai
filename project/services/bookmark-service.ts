import { collection, addDoc } from 'firebase/firestore';
import { db, auth } from './firebaseConfig';

export interface BookmarkData {
  questionId: string;
  questionText: string;
  testTitle?: string;
  notes?: string;
  explanation?: string;
  options?: string[];
  correctAnswerIndex?: number;
  topic?: string;
  questionTextHindi?: string;
  optionsHindi?: string[];
  explanationHindi?: string;
}

function stripHtml(raw: unknown): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>?/gm, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildBookmarkPayload(q: any, testTitle?: string): BookmarkData {
  const expEn =
    typeof q.explanation === 'string'
      ? q.explanation
      : q.explanation?.english || q.explanationEnglish || '';
  const expHi =
    typeof q.explanation === 'object' && q.explanation
      ? q.explanation.hindi || ''
      : q.explanationHindi || '';

  const cleanExpEn = stripHtml(expEn);
  const cleanExpHi = stripHtml(expHi);
  const cleanOptions = Array.isArray(q.options)
    ? q.options.map((o: any) => stripHtml(String(o)))
    : undefined;
  const cleanOptionsHi = Array.isArray(q.optionsHindi)
    ? q.optionsHindi.map((o: any) => stripHtml(String(o)))
    : undefined;

  return {
    questionId: q.id || q.questionId || `q_${Date.now()}`,
    questionText: stripHtml(q.questionText || q.question || ''),
    testTitle: testTitle || undefined,
    notes: cleanExpEn || cleanExpHi || undefined,
    explanation: cleanExpEn || undefined,
    options: cleanOptions,
    correctAnswerIndex:
      typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : undefined,
    topic: q.topic || undefined,
    questionTextHindi: q.questionTextHindi ? stripHtml(q.questionTextHindi) : undefined,
    optionsHindi: cleanOptionsHi,
    explanationHindi: cleanExpHi || undefined,
  };
}

/**
 * Add a bookmark for the current user
 */
export const addBookmark = async (bookmarkData: BookmarkData): Promise<string> => {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be authenticated to add bookmarks');
  }

  try {
    // Remove undefined keys before writing to Firestore
    const sanitized: Record<string, any> = {};
    Object.entries(bookmarkData).forEach(([k, v]) => {
      if (v !== undefined) sanitized[k] = v;
    });

    const bookmarksRef = collection(db, `users/${user.uid}/bookmarks`);
    const docRef = await addDoc(bookmarksRef, {
      ...sanitized,
      createdAt: new Date().toISOString(),
      userId: user.uid,
    });

    return docRef.id;
  } catch (error) {
    console.error('Error adding bookmark:', error);
    throw error;
  }
};
