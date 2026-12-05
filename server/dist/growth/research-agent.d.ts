import { ExamCategory } from './content-store';
export interface VerifiedQuestionSample {
    exam: ExamCategory;
    topic: string;
    paperFilename: string;
    questionId: string;
    questionEn: string;
    questionHi: string;
    optionsEn: string[];
    correctIndex: number;
    answerText: string;
    explanationEn: string;
    explanationHi: string;
}
/**
 * Extracts verified, non-quarantined questions from tests_json/ across
 * UPSC Principal, UP Principal, DSSSB TGT, and DSSSB PGT.
 */
export declare function sampleVerifiedQuestions(limitPerExam?: number): Record<ExamCategory, VerifiedQuestionSample[]>;
export declare const EXAM_PLAYLIST_MAP: Record<ExamCategory, string>;
//# sourceMappingURL=research-agent.d.ts.map