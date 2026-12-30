"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Idempotent CMS Migration CLI
 *
 * Seeds data/cms_state.json, data/digital_books_catalog.json, and
 * data/daily_notes_catalog.json WITHOUT modifying any existing orders,
 * payments, customer PDFs, or Firestore data.
 *
 * Usage:
 *   npm run build
 *   npm run migrate:cms -- --dry-run
 *   npm run migrate:cms
 */
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const cms_store_1 = require("../services/cms-store");
const digital_books_store_1 = require("../services/digital-books-store");
const notes_catalog_store_1 = require("../services/notes-catalog-store");
const notes_1 = require("../routes/notes");
function main() {
    const dryRun = process.argv.includes('--dry-run');
    const dataDir = path_1.default.resolve(process.cwd(), 'data');
    const files = {
        cms: path_1.default.join(dataDir, 'cms_state.json'),
        books: path_1.default.join(dataDir, 'digital_books_catalog.json'),
        notes: path_1.default.join(dataDir, 'daily_notes_catalog.json'),
    };
    if (dryRun) {
        const defCms = (0, cms_store_1.createDefaultCmsState)();
        console.log('[migrate-cms] DRY RUN — no files will be written:');
        console.log(`  data directory: ${dataDir}`);
        console.log(`  cms_state.json             -> ${fs_1.default.existsSync(files.cms) ? 'EXISTS (preserved)' : `WOULD CREATE (exams=${defCms.exams.length}, sections=${defCms.homepage.sections.length})`}`);
        console.log(`  digital_books_catalog.json -> ${fs_1.default.existsSync(files.books) ? 'EXISTS (preserved)' : 'WOULD CREATE (4 legacy digital editions: ASTRA-DIGITAL-EN, ASTRA-DIGITAL-HI, ASTRA-UPESSC-EN, ASTRA-UPESSC-HI + 2 bundles)'}`);
        console.log(`  daily_notes_catalog.json   -> ${fs_1.default.existsSync(files.notes) ? 'EXISTS (preserved)' : `WOULD CREATE (${notes_1.DAILY_NOTES_CATALOG.length} seeded notes)`}`);
        console.log('  digital_book_orders.json   -> NEVER TOUCHED');
        console.log('  digital_books/*.pdf        -> NEVER TOUCHED');
        return;
    }
    const cms = (0, cms_store_1.loadCmsState)();
    const books = (0, digital_books_store_1.loadDigitalCatalogStore)();
    const notes = (0, notes_catalog_store_1.loadNotesCatalogStore)(notes_1.DAILY_NOTES_CATALOG);
    console.log('[migrate-cms] Complete (idempotent, non-destructive):');
    console.log(`  cms_state.json             -> schema v${cms.schemaVersion}, exams=${cms.exams.length}, sections=${cms.homepage.sections.length}`);
    console.log(`  digital_books_catalog.json -> version=${books.version}, editions=${books.editions.length}, bundles=${books.bundles.length}`);
    console.log(`  daily_notes_catalog.json   -> version=${notes.version}, items=${notes.items.length}`);
}
main();
//# sourceMappingURL=migrate-cms.js.map