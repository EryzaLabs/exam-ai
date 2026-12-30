import fs from 'fs';
import path from 'path';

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

const NOTES_CATALOG_FILE = path.resolve(process.cwd(), 'data/daily_notes_catalog.json');

let cache: NotesCatalogStore | null = null;
let cacheMtime = 0;

export function loadNotesCatalogStore(seedItems: DailyNoteEntry[]): NotesCatalogStore {
  try {
    if (fs.existsSync(NOTES_CATALOG_FILE)) {
      const stat = fs.statSync(NOTES_CATALOG_FILE);
      if (cache && stat.mtimeMs === cacheMtime) {
        return cache;
      }
      const parsed = JSON.parse(fs.readFileSync(NOTES_CATALOG_FILE, 'utf-8'));
      if (parsed && Array.isArray(parsed.items)) {
        cache = {
          schemaVersion: parsed.schemaVersion || 1,
          version: typeof parsed.version === 'number' ? parsed.version : 1,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          items: parsed.items,
        };
        cacheMtime = stat.mtimeMs;
        return cache;
      }
    }
  } catch (err) {
    console.warn('[NotesCatalog] Failed to read JSON, seeding defaults:', (err as any)?.message);
  }
  const initial: NotesCatalogStore = {
    schemaVersion: 1,
    version: 1,
    updatedAt: new Date().toISOString(),
    items: seedItems.map((it) => ({ ...it, examId: it.examId || 'upsc', isPublished: it.isPublished !== false })),
  };
  saveNotesCatalogStore(initial);
  return initial;
}

export function saveNotesCatalogStore(store: NotesCatalogStore): void {
  store.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(NOTES_CATALOG_FILE), { recursive: true });
  const tmp = `${NOTES_CATALOG_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tmp, NOTES_CATALOG_FILE);
  try {
    cache = store;
    cacheMtime = fs.statSync(NOTES_CATALOG_FILE).mtimeMs;
  } catch {
    cache = store;
  }
}

export function getPublishedNotes(seedItems: DailyNoteEntry[], examId?: string): DailyNoteEntry[] {
  const store = loadNotesCatalogStore(seedItems);
  const nowMs = Date.now();
  return store.items
    .filter((it) => {
      if (it.isPublished === false) return false;
      if (it.publishAt && nowMs < new Date(it.publishAt).getTime()) return false;
      if (examId && examId !== 'all' && it.examId && it.examId !== examId) return false;
      return true;
    })
    .sort((a, b) => (a.day ?? 999) - (b.day ?? 999));
}
