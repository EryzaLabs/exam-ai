export interface NotePdfItem {
    id: string;
    label: string;
    language: 'English' | 'Hindi';
    filename: string;
    pages: number;
    kind: 'notes' | 'mcqs';
}
export interface DailyNoteEntry {
    id: string;
    day: number;
    title: string;
    chapter: string;
    description: string;
    examId?: string;
    isFreePreview: boolean;
    isPublished?: boolean;
    publishAt?: string | null;
    pdfs: NotePdfItem[];
    mockTest: {
        testId: string;
        filename: string;
        title: string;
        questionCount: number;
        durationMinutes: number;
    };
}
export interface NotesCatalogStore {
    schemaVersion: number;
    version: number;
    updatedAt: string;
    items: DailyNoteEntry[];
}
export declare function loadNotesCatalogStore(seedItems: DailyNoteEntry[]): NotesCatalogStore;
export declare function saveNotesCatalogStore(store: NotesCatalogStore): void;
export declare function getPublishedNotes(seedItems: DailyNoteEntry[], examId?: string): DailyNoteEntry[];
//# sourceMappingURL=notes-catalog-store.d.ts.map