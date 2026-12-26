import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth, db } from './firebaseConfig';
import { 
  doc, 
  setDoc, 
  getDoc, 
  deleteDoc, 
  collection, 
  query, 
  orderBy, 
  getDocs 
} from 'firebase/firestore';
import { TestAttempt, TestAnalytics } from './ssc-cgl-service';
import UserService from './user-service';

export interface SavedTestState {
  testId: string;
  attemptId: string;
  currentQuestionIndex: number;
  timeRemaining: number;
  endTime?: number;
  questionStates: Record<string, any>; // Changed from array to object
  answers: Record<string, number>;
  lastUpdated: number;
  questionOrder?: string[]; // Array of question IDs in shuffled order
  testTitle?: string;
  totalQuestions?: number;
  filename?: string;
}

export interface TestResult extends TestAnalytics {
  date: string; // ISO string
  testTitle?: string;
  filename?: string;
  answers?: any[];
  id?: string; // Firestore ID
  answerGenerationStatus?: 'not-needed' | 'pending' | 'in-progress' | 'completed' | 'failed';
  evaluationStatus?: 'pending' | 'completed';
  answerGenerationError?: string;
  questionOrder?: string[]; // Array of question IDs in the order they were presented to the user
  totalQuestions?: number;
  totalCorrect?: number;
  totalIncorrect?: number;
  totalUnattempted?: number;
  rank?: number;
  userAnswers?: any[];
  questionStates?: Record<string, any>;
}

const getUserScope = (): string => auth.currentUser?.uid || 'guest';

const safeDocId = (id: string) => String(id).replace(/\//g, '__');

export const TestProgressService = {
  getScopedActiveKey(id: string): string {
    return `@active_test_${getUserScope()}_${id}`;
  },

  getScopedActiveIdsKey(): string {
    return `@active_test_ids_${getUserScope()}`;
  },

  getScopedResultKey(attemptId: string): string {
    return `@test_result_${getUserScope()}_${attemptId}`;
  },

  getScopedLatestResultKey(): string {
    return `@latest_test_result_${getUserScope()}`;
  },

  getScopedHistoryIdsKey(): string {
    return `@test_history_ids_${getUserScope()}`;
  },

  async clearUnscopedLegacyTestCache(): Promise<void> {
    try {
      const legacyStaticKeys = [
        '@active_test_ids',
        '@test_history_ids',
        '@latest_test_result',
        '@profile_completed',
        '@course_subscription_status',
      ];
      if (typeof window !== 'undefined' && window.localStorage) {
        const toRemove: string[] = [...legacyStaticKeys];
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && (k.startsWith('@active_test_') || k.startsWith('@test_result_'))) {
            // Remove unscoped or guest keys on account switch/logout
            if (!k.startsWith('@active_test_ids_') && !k.startsWith('@test_result_')) {
              toRemove.push(k);
            } else if (k.startsWith('@active_test_guest_') || k.startsWith('@test_result_guest_')) {
              toRemove.push(k);
            }
          }
        }
        toRemove.forEach((k) => {
          try { window.localStorage.removeItem(k); } catch {}
        });
      }
      await AsyncStorage.multiRemove(legacyStaticKeys).catch(() => {});
    } catch {}
  },

  // --- Active Test Management ---

  async saveCurrentTest(state: SavedTestState): Promise<void> {
    try {
      // Ensure clean serialization
      const cleanState = JSON.parse(JSON.stringify(state));
      const keyPrimary = this.getScopedActiveKey(state.testId);
      const keyFilename = state.filename && state.filename !== state.testId
        ? this.getScopedActiveKey(state.filename)
        : null;
      const idsKey = this.getScopedActiveIdsKey();

      // 1. Synchronously save to Web localStorage if available for immediate reload resilience
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const serialized = JSON.stringify(cleanState);
          window.localStorage.setItem(keyPrimary, serialized);
          if (keyFilename) {
            window.localStorage.setItem(keyFilename, serialized);
          }
        } catch {}
      }

      // 2. Always save to local AsyncStorage for cross-platform retrieval
      try {
        await AsyncStorage.setItem(keyPrimary, JSON.stringify(cleanState));
        if (keyFilename) {
          await AsyncStorage.setItem(keyFilename, JSON.stringify(cleanState));
        }
        const rawIds = await AsyncStorage.getItem(idsKey);
        const ids: string[] = rawIds ? JSON.parse(rawIds) : [];
        if (!ids.includes(state.testId)) {
          await AsyncStorage.setItem(idsKey, JSON.stringify([...ids, state.testId]));
        }
      } catch (storageErr) {
        console.warn('AsyncStorage save failed for test progress:', storageErr);
      }

      // 3. Sync to Firestore if authenticated
      const user = auth.currentUser;
      if (user) {
        const docRef = doc(db, 'users', user.uid, 'active_tests', safeDocId(state.testId));
        await setDoc(docRef, cleanState);
      }
    } catch (e) {
      console.error('Failed to save test progress', e);
      throw e;
    }
  },

  async getTestProgress(testId: string): Promise<SavedTestState | null> {
    try {
      if (!testId) return null;
      const scopedKey = this.getScopedActiveKey(testId);

      // 1. Check synchronous Web localStorage first for zero-latency reload recovery
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const direct = window.localStorage.getItem(scopedKey);
          if (direct) {
            return JSON.parse(direct) as SavedTestState;
          }
        } catch {}
      }

      // 2. Fallback to local AsyncStorage
      const local = await AsyncStorage.getItem(scopedKey);
      if (local) {
        return JSON.parse(local) as SavedTestState;
      }

      // 3. Check Firestore if authenticated
      const user = auth.currentUser;
      if (user) {
        try {
          const docRef = doc(db, 'users', user.uid, 'active_tests', safeDocId(testId));
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            return docSnap.data() as SavedTestState;
          }
        } catch (fsErr) {
          console.warn('Firestore getTestProgress failed, trying local storage:', fsErr);
        }
      }

      return null;
    } catch (e) {
      console.error('Failed to load current test', e);
      return null;
    }
  },

  async clearTestProgress(testId: string): Promise<void> {
    try {
      if (!testId) return;
      const scopedKey = this.getScopedActiveKey(testId);
      const idsKey = this.getScopedActiveIdsKey();

      // 1. Remove from Web localStorage
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.removeItem(scopedKey);
        } catch {}
      }

      // 2. Remove from local AsyncStorage
      try {
        await AsyncStorage.removeItem(scopedKey);
        const rawIds = await AsyncStorage.getItem(idsKey);
        if (rawIds) {
          const ids: string[] = JSON.parse(rawIds);
          const filtered = ids.filter((id) => id !== testId);
          await AsyncStorage.setItem(idsKey, JSON.stringify(filtered));
        }
      } catch (storageErr) {
        console.warn('AsyncStorage clear failed:', storageErr);
      }

      // 3. Remove from Firestore
      const user = auth.currentUser;
      if (user) {
        const docRef = doc(db, 'users', user.uid, 'active_tests', safeDocId(testId));
        await deleteDoc(docRef);
      }
    } catch (e) {
      console.error('Failed to clear current test', e);
    }
  },

  async getSavedTests(): Promise<SavedTestState[]> {
    const testsMap = new Map<string, SavedTestState>();
    const idsKey = this.getScopedActiveIdsKey();

    // 1. Load from local AsyncStorage (scoped to current user)
    try {
      const rawIds = await AsyncStorage.getItem(idsKey);
      if (rawIds) {
        const ids: string[] = JSON.parse(rawIds);
        for (const id of ids) {
          const item = await AsyncStorage.getItem(this.getScopedActiveKey(id));
          if (item) {
            const parsed = JSON.parse(item) as SavedTestState;
            testsMap.set(parsed.testId, parsed);
          }
        }
      }
    } catch (storageErr) {
      console.warn('AsyncStorage getSavedTests error:', storageErr);
    }

    // 2. Merge with Firestore active_tests
    try {
      const user = auth.currentUser;
      if (user) {
        const colRef = collection(db, 'users', user.uid, 'active_tests');
        const snap = await getDocs(colRef);
        snap.docs.forEach((d) => {
          const data = d.data() as SavedTestState;
          const existing = testsMap.get(data.testId);
          if (!existing || (data.lastUpdated || 0) > (existing.lastUpdated || 0)) {
            testsMap.set(data.testId, data);
          }
        });
      }
    } catch (e) {
      console.error('Failed to get saved tests from Firestore', e);
    }

    // Sort by lastUpdated descending (most recently played first)
    return Array.from(testsMap.values()).sort(
      (a, b) => (b.lastUpdated || 0) - (a.lastUpdated || 0)
    );
  },

  // --- History Management ---

  async saveTestResult(result: TestResult): Promise<void> {
    try {
      const cleanResult = JSON.parse(JSON.stringify(result));
      const resultKey = this.getScopedResultKey(result.attemptId);
      const latestKey = this.getScopedLatestResultKey();
      const historyIdsKey = this.getScopedHistoryIdsKey();

      // 1. Synchronously save to Web localStorage for instant zero-latency page transition
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const serialized = JSON.stringify(cleanResult);
          window.localStorage.setItem(resultKey, serialized);
          window.localStorage.setItem(latestKey, serialized);
        } catch {}
      }

      // 2. Always cache in local AsyncStorage for instant loading
      try {
        const serialized = JSON.stringify(cleanResult);
        await AsyncStorage.setItem(resultKey, serialized);
        await AsyncStorage.setItem(latestKey, serialized);
        const rawIds = await AsyncStorage.getItem(historyIdsKey);
        const ids: string[] = rawIds ? JSON.parse(rawIds) : [];
        if (!ids.includes(result.attemptId)) {
          await AsyncStorage.setItem(historyIdsKey, JSON.stringify([result.attemptId, ...ids]));
        }
      } catch (storageErr) {
        console.warn('AsyncStorage save error for test result:', storageErr);
      }

      // 3. Save to Firestore if authenticated
      const user = auth.currentUser;
      if (user) {
        try {
          const docRef = doc(db, 'users', user.uid, 'history', safeDocId(result.attemptId));
          await setDoc(docRef, cleanResult);

          // Calculate total attempted from section analytics
          const totalAttempted = result.sectionAnalytics
            ? result.sectionAnalytics.reduce((sum, section) => sum + (section.attempted || 0), 0)
            : result.totalQuestions || 0;

          // Update user statistics in background
          UserService.updateUserStats({
            questionsAttempted: totalAttempted,
            accuracy: result.accuracy || 0,
            totalTests: 1,
          }).catch((err) => console.error('Failed to update user stats:', err));
        } catch (fsErr) {
          console.warn('Firestore saveTestResult error:', fsErr);
        }
      }
    } catch (e) {
      console.error('Failed to save test result', e);
      throw e;
    }
  },

  async getTestHistory(): Promise<TestResult[]> {
    const historyMap = new Map<string, TestResult>();
    const historyIdsKey = this.getScopedHistoryIdsKey();

    // 1. Load from AsyncStorage first (scoped to current user) in parallel
    try {
      const rawIds = await AsyncStorage.getItem(historyIdsKey);
      if (rawIds) {
        const ids: string[] = JSON.parse(rawIds);
        const items = await Promise.all(
          ids.map((id) => AsyncStorage.getItem(this.getScopedResultKey(id)).catch(() => null))
        );
        for (const item of items) {
          if (item) {
            const parsed = JSON.parse(item) as TestResult;
            if (parsed?.attemptId) historyMap.set(parsed.attemptId, parsed);
          }
        }
      }
    } catch (storageErr) {
      console.warn('AsyncStorage getTestHistory error:', storageErr);
    }

    // 2. Fetch from Firestore (authoritative — overrides stale local cache)
    try {
      const user = auth.currentUser;
      if (user) {
        const historyRef = collection(db, 'users', user.uid, 'history');
        let querySnapshot;
        try {
          querySnapshot = await getDocs(query(historyRef, orderBy('date', 'desc')));
        } catch {
          querySnapshot = await getDocs(historyRef);
        }
        querySnapshot.forEach((d) => {
          const data = d.data() as TestResult;
          const key = data?.attemptId || d.id;
          if (key) historyMap.set(key, data);
        });
      }
    } catch (e) {
      console.error('Failed to get history from Firestore', e);
    }

    return Array.from(historyMap.values()).sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  },
  
  async getTestResult(attemptId: string): Promise<TestResult | undefined> {
    try {
      // 1. When logged in, prefer fresh data from Firestore so regraded scores show up
      const user = auth.currentUser;
      if (user) {
        try {
          const docRef = doc(db, 'users', user.uid, 'history', safeDocId(attemptId));
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const fresh = docSnap.data() as TestResult;
            const serialized = JSON.stringify(fresh);
            const resultKey = this.getScopedResultKey(attemptId);
            if (typeof window !== 'undefined' && window.localStorage) {
              try { window.localStorage.setItem(resultKey, serialized); } catch {}
            }
            AsyncStorage.setItem(resultKey, serialized).catch(() => {});
            return fresh;
          }
        } catch (fsErr) {
          console.warn('Firestore getTestResult fallback to cache:', fsErr);
        }
      }

      // 2. Fallback to local AsyncStorage (offline / guest / just submitted)
      const cached = await AsyncStorage.getItem(this.getScopedResultKey(attemptId));
      if (cached) {
        return JSON.parse(cached) as TestResult;
      }

      return undefined;
    } catch (e) {
      console.error('Failed to get test result', e);
      return undefined;
    }
  },

  async getLatestTestResult(): Promise<TestResult | undefined> {
    try {
      const latestKey = this.getScopedLatestResultKey();
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const direct = window.localStorage.getItem(latestKey);
          if (direct) return JSON.parse(direct) as TestResult;
        } catch {}
      }
      const cached = await AsyncStorage.getItem(latestKey);
      if (cached) {
        return JSON.parse(cached) as TestResult;
      }
      return undefined;
    } catch {
      return undefined;
    }
  },

  // Update answer generation status for a test result
  async updateAnswerGenerationStatus(
    attemptId: string, 
    status: 'pending' | 'in-progress' | 'completed' | 'failed',
    error?: string
  ): Promise<void> {
    try {
      const user = auth.currentUser;
      if (!user) {
        console.error('No user logged in, cannot update status');
        return;
      }

      console.log(`Updating answer status for attemptId: ${attemptId} to ${status}`);
      
      const docRef = doc(db, 'users', user.uid, 'history', safeDocId(attemptId));
      const updateData: any = { 
        answerGenerationStatus: status,
        lastUpdated: Date.now()
      };
      
      if (error) {
        updateData.answerGenerationError = error;
      }

      // If completed, also update evaluation status
      if (status === 'completed') {
        updateData.evaluationStatus = 'completed';
        console.log('Also updating evaluationStatus to completed');
      }

      await setDoc(docRef, updateData, { merge: true });
      console.log('✅ Status update successful in Firebase');
    } catch (e) {
      console.error('❌ Failed to update answer generation status:', e);
    }
  },

  /**
   * Re-evaluate a test with AI-generated answers
   */
  async reevaluateTest(attemptId: string, aiAnswers: any): Promise<TestResult | undefined> {
    try {
      const user = auth.currentUser;
      if (!user) return undefined;

      // Get original test result
      const testResult = await this.getTestResult(attemptId);
      if (!testResult) return undefined;

      console.log('Re-evaluating test:', attemptId);
      
      // TODO: Implement actual re-evaluation logic
      // This would need to fetch the user's answers and compare with AI answers
      // For now, just update the status
      
      const docRef = doc(db, 'users', user.uid, 'history', safeDocId(attemptId));
      const updateData = {
        evaluationStatus: 'completed',
        answerGenerationStatus: 'completed',
        lastUpdated: Date.now()
      };

      await setDoc(docRef, updateData, { merge: true });
      
      // Return updated result
      return await this.getTestResult(attemptId);
    } catch (e) {
      console.error('Failed to re-evaluate test:', e);
      return undefined;
    }
  }
};
