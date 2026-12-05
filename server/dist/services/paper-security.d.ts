export interface CatalogEntry {
    id: string;
    testId: string;
    title: string;
    filename: string;
    hasAnswers?: boolean;
    series?: string;
    isFreeSample?: boolean;
    [key: string]: any;
}
/**
 * Designates the first 2 papers per exam track (full_mocks, topic_wise, tgt, pgt)
 * as free sample papers so guests can try 2 tests without signing up.
 */
export declare function markFreeSamplePapers(catalog: CatalogEntry[]): Set<string>;
/**
 * Strips all answer keys and explanations before sending a paper to a test-taker,
 * filters quarantined empty-stem questions, and disambiguates duplicate question IDs.
 */
export declare function stripAnswerKeysFromPaper(rawPaper: any, filename?: string): any;
export interface SubmittedAnswerInput {
    questionId: string;
    selectedOption: number | null;
    timeTaken?: number;
}
export declare class GradingValidationError extends Error {
    constructor(message: string);
}
export declare function gradeSubmittedPaper(params: {
    paperData: any;
    filename: string;
    answers: SubmittedAnswerInput[];
    timeTakenSeconds?: number;
}): {
    overallScore: number;
    totalMarks: number;
    totalQuestions: number;
    totalAttempted: number;
    totalCorrect: number;
    totalIncorrect: number;
    totalUnattempted: number;
    accuracy: number;
    timeTaken: number;
    sectionAnalytics: {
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
    }[];
    gradedAnswers: {
        questionId: string;
        selectedOption: number | null;
        correctAnswerIndex: number;
        correctAnswerText: string;
        isCorrect: boolean;
        marksAwarded: number;
        timeTaken: number;
        explanation: {
            english: string;
            hindi?: string;
        };
        keyConcepts: string[];
    }[];
};
//# sourceMappingURL=paper-security.d.ts.map