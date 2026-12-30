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
import fs from 'fs';
import path from 'path';
import { createDefaultCmsState, loadCmsState } from '../services/cms-store';
import { loadDigitalCatalogStore } from '../services/digital-books-store';
import { loadNotesCatalogStore } from '../services/notes-catalog-store';
import { DAILY_NOTES_CATALOG } from '../routes/notes';

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const dataDir = path.resolve(process.cwd(), 'data');

  const files = {
    cms: path.join(dataDir, 'cms_state.json'),
    books: path.join(dataDir, 'digital_books_catalog.json'),
    notes: path.join(dataDir, 'daily_notes_catalog.json'),
  };

  if (dryRun) {
    const defCms = createDefaultCmsState();
    console.log('[migrate-cms] DRY RUN — no files will be written:');
    console.log(`  data directory: ${dataDir}`);
    console.log(`  cms_state.json             -> ${fs.existsSync(files.cms) ? 'EXISTS (preserved)' : `WOULD CREATE (exams=${defCms.exams.length}, sections=${defCms.homepage.sections.length})`}`);
    console.log(`  digital_books_catalog.json -> ${fs.existsSync(files.books) ? 'EXISTS (preserved)' : 'WOULD CREATE (4 legacy digital editions: ASTRA-DIGITAL-EN, ASTRA-DIGITAL-HI, ASTRA-UPESSC-EN, ASTRA-UPESSC-HI + 2 bundles)'}`);
    console.log(`  daily_notes_catalog.json   -> ${fs.existsSync(files.notes) ? 'EXISTS (preserved)' : `WOULD CREATE (${DAILY_NOTES_CATALOG.length} seeded notes)`}`);
    console.log('  digital_book_orders.json   -> NEVER TOUCHED');
    console.log('  digital_books/*.pdf        -> NEVER TOUCHED');
    return;
  }

  const cms = loadCmsState();
  const books = loadDigitalCatalogStore();
  const notes = loadNotesCatalogStore(DAILY_NOTES_CATALOG);

  console.log('[migrate-cms] Complete (idempotent, non-destructive):');
  console.log(`  cms_state.json             -> schema v${cms.schemaVersion}, exams=${cms.exams.length}, sections=${cms.homepage.sections.length}`);
  console.log(`  digital_books_catalog.json -> version=${books.version}, editions=${books.editions.length}, bundles=${books.bundles.length}`);
  console.log(`  daily_notes_catalog.json   -> version=${notes.version}, items=${notes.items.length}`);
}

main();
