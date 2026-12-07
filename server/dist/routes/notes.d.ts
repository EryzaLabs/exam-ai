declare const router: import("express-serve-static-core").Router;
export interface DailyNoteEntry {
    id: string;
    day: number;
    title: string;
    chapter: string;
    description: string;
    isFreePreview: boolean;
    pdfs: Array<{
        id: string;
        label: string;
        language: 'English' | 'Hindi';
        filename: string;
        pages: number;
        kind: 'notes' | 'mcqs';
    }>;
    mockTest: {
        testId: string;
        filename: string;
        title: string;
        questionCount: number;
        durationMinutes: number;
    };
}
export declare const DAILY_NOTES_CATALOG: DailyNoteEntry[];
export default router;
//# sourceMappingURL=notes.d.ts.map