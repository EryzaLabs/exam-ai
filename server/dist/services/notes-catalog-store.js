"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadNotesCatalogStore = loadNotesCatalogStore;
exports.saveNotesCatalogStore = saveNotesCatalogStore;
exports.getPublishedNotes = getPublishedNotes;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const NOTES_CATALOG_FILE = path_1.default.resolve(process.cwd(), 'data/daily_notes_catalog.json');
let cache = null;
let cacheMtime = 0;
function loadNotesCatalogStore(seedItems) {
    try {
        if (fs_1.default.existsSync(NOTES_CATALOG_FILE)) {
            const stat = fs_1.default.statSync(NOTES_CATALOG_FILE);
            if (cache && stat.mtimeMs === cacheMtime) {
                return cache;
            }
            const parsed = JSON.parse(fs_1.default.readFileSync(NOTES_CATALOG_FILE, 'utf-8'));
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
    }
    catch (err) {
        console.warn('[NotesCatalog] Failed to read JSON, seeding defaults:', err?.message);
    }
    const initial = {
        schemaVersion: 1,
        version: 1,
        updatedAt: new Date().toISOString(),
        items: seedItems.map((it) => ({ ...it, examId: it.examId || 'upsc', isPublished: it.isPublished !== false })),
    };
    saveNotesCatalogStore(initial);
    return initial;
}
function saveNotesCatalogStore(store) {
    store.updatedAt = new Date().toISOString();
    fs_1.default.mkdirSync(path_1.default.dirname(NOTES_CATALOG_FILE), { recursive: true });
    const tmp = `${NOTES_CATALOG_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs_1.default.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf-8');
    fs_1.default.renameSync(tmp, NOTES_CATALOG_FILE);
    try {
        cache = store;
        cacheMtime = fs_1.default.statSync(NOTES_CATALOG_FILE).mtimeMs;
    }
    catch {
        cache = store;
    }
}
function getPublishedNotes(seedItems, examId) {
    const store = loadNotesCatalogStore(seedItems);
    const nowMs = Date.now();
    return store.items
        .filter((it) => {
        if (it.isPublished === false)
            return false;
        if (it.publishAt && nowMs < new Date(it.publishAt).getTime())
            return false;
        if (examId && examId !== 'all' && it.examId && it.examId !== examId)
            return false;
        return true;
    })
        .sort((a, b) => (a.day ?? 999) - (b.day ?? 999));
}
//# sourceMappingURL=notes-catalog-store.js.map