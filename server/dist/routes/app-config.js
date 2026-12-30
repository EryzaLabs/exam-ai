"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminCmsRouter = exports.publicAppRouter = void 0;
const express_1 = require("express");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const multer_1 = __importDefault(require("multer"));
const auth_1 = require("../middleware/auth");
const cms_store_1 = require("../services/cms-store");
const digital_books_store_1 = require("../services/digital-books-store");
const notes_1 = require("./notes");
const notes_catalog_store_1 = require("../services/notes-catalog-store");
exports.publicAppRouter = (0, express_1.Router)();
exports.adminCmsRouter = (0, express_1.Router)();
// Upload handling (strict MIME + size limits)
const upload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 80 * 1024 * 1024 }, // 80 MB max for digital book PDFs
});
function actorOf(req) {
    return { uid: req.authUid || null, email: req.authEmail || 'admin' };
}
function sendWithETag(req, res, payload, maxAgeSec = 20) {
    const etag = (0, cms_store_1.computeETag)(payload);
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', `public, max-age=${maxAgeSec}, stale-while-revalidate=60`);
    if (req.headers['if-none-match'] === etag) {
        return res.status(304).end();
    }
    return res.json(payload);
}
// ============================================================================
// PUBLIC APP ENDPOINTS (/api/app/*)
// ============================================================================
/**
 * GET /api/app/bootstrap
 * Ultra-lightweight manifest polled on launch, foreground, and <=60s active interval.
 */
exports.publicAppRouter.get('/bootstrap', (req, res) => {
    const cms = (0, cms_store_1.loadCmsState)();
    const booksStore = (0, digital_books_store_1.loadDigitalCatalogStore)();
    const notesStore = (0, notes_catalog_store_1.loadNotesCatalogStore)(notes_1.DAILY_NOTES_CATALOG);
    const payload = {
        schemaVersion: cms.schemaVersion,
        configVersion: cms.versions.config,
        booksVersion: Math.max(cms.versions.books, booksStore.version),
        examsVersion: cms.versions.exams,
        notesVersion: Math.max(cms.versions.notes, notesStore.version),
        testsVersion: cms.versions.tests,
        homepageVersion: cms.versions.homepage,
        bannersVersion: cms.versions.banners,
        offersVersion: cms.versions.offers,
        minimumSupportedBuild: cms.updatePolicy.minimumSupportedBuild,
        latestBuild: cms.updatePolicy.latestBuild,
        updatePolicy: cms.updatePolicy,
        maintenance: cms.maintenance,
        featureFlags: cms.featureFlags,
        updatedAt: cms.updatedAt,
    };
    return sendWithETag(req, res, payload, 15);
});
/**
 * GET /api/app/config
 * Feature flags, active announcements/banners, active offers, update policy.
 */
exports.publicAppRouter.get('/config', (req, res) => {
    const cms = (0, cms_store_1.loadCmsState)();
    const examId = String(req.query.examId || 'all').trim().toLowerCase();
    const platform = String(req.query.platform || '').trim().toLowerCase();
    const banners = (0, cms_store_1.filterActiveBySchedule)(cms.banners).filter((b) => {
        if (b.examIds?.length && examId !== 'all' && !b.examIds.includes(examId))
            return false;
        if (b.platforms?.length && platform && !b.platforms.includes(platform))
            return false;
        return true;
    });
    const offers = (0, cms_store_1.filterActiveBySchedule)(cms.offers).filter((o) => {
        if (o.examIds?.length && examId !== 'all' && !o.examIds.includes(examId))
            return false;
        return true;
    });
    const payload = {
        schemaVersion: cms.schemaVersion,
        configVersion: cms.versions.config,
        bannersVersion: cms.versions.banners,
        offersVersion: cms.versions.offers,
        featureFlags: cms.featureFlags,
        maintenance: cms.maintenance,
        updatePolicy: cms.updatePolicy,
        banners,
        offers,
        updatedAt: cms.updatedAt,
    };
    return sendWithETag(req, res, payload, 20);
});
/**
 * GET /api/app/homepage
 * Server-driven homepage section layout targeted to the requesting client.
 */
exports.publicAppRouter.get('/homepage', auth_1.optionalAuth, (req, res) => {
    const cms = (0, cms_store_1.loadCmsState)();
    const examId = String(req.query.examId || 'all').trim().toLowerCase();
    const lang = String(req.query.lang || 'en').trim().toLowerCase();
    const platform = String(req.query.platform || 'android').trim().toLowerCase();
    const appBuild = Number(req.query.appBuild || 0) || undefined;
    const isSubscribed = req.query.isSubscribed === 'true';
    const isHighestTier = req.query.isHighestTier === 'true';
    const sections = (0, cms_store_1.filterSectionsForClient)(cms.homepage.sections, {
        examId,
        lang,
        platform,
        appBuild,
        isSubscribed,
        isHighestTier,
    });
    const payload = {
        schemaVersion: cms.schemaVersion,
        revision: cms.versions.homepage,
        supportedTypes: Array.from(cms_store_1.SUPPORTED_SECTION_TYPES),
        sections,
        updatedAt: cms.updatedAt,
    };
    return sendWithETag(req, res, payload, 20);
});
/**
 * GET /api/app/exams
 * Dynamic exam catalog.
 */
exports.publicAppRouter.get('/exams', (req, res) => {
    const cms = (0, cms_store_1.loadCmsState)();
    const includeDisabled = req.query.all === 'true';
    const exams = cms.exams
        .filter((e) => includeDisabled || e.enabled !== false)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
    const payload = {
        schemaVersion: cms.schemaVersion,
        examsVersion: cms.versions.exams,
        exams,
        updatedAt: cms.updatedAt,
    };
    return sendWithETag(req, res, payload, 30);
});
// ============================================================================
// ADMIN CMS ENDPOINTS (/api/admin/cms/* — strictly requireAdmin)
// ============================================================================
exports.adminCmsRouter.use(auth_1.requireAdmin);
exports.adminCmsRouter.get('/overview', (_req, res) => {
    const cms = (0, cms_store_1.loadCmsState)();
    const booksStore = (0, digital_books_store_1.loadDigitalCatalogStore)();
    const notesStore = (0, notes_catalog_store_1.loadNotesCatalogStore)(notes_1.DAILY_NOTES_CATALOG);
    return res.json({
        success: true,
        versions: {
            ...cms.versions,
            books: Math.max(cms.versions.books, booksStore.version),
            notes: Math.max(cms.versions.notes, notesStore.version),
        },
        featureFlags: cms.featureFlags,
        maintenance: cms.maintenance,
        updatePolicy: cms.updatePolicy,
        homepage: cms.homepage,
        banners: cms.banners,
        offers: cms.offers,
        exams: cms.exams,
        supportedSectionTypes: Array.from(cms_store_1.SUPPORTED_SECTION_TYPES),
        books: booksStore.editions,
        bundles: booksStore.bundles,
        notes: notesStore.items,
        history: cms.history,
        auditLogs: cms.auditLogs.slice(0, 50),
    });
});
// --- DIGITAL BOOKS CMS ---
exports.adminCmsRouter.get('/books', (_req, res) => {
    const store = (0, digital_books_store_1.loadDigitalCatalogStore)();
    return res.json({
        success: true,
        version: store.version,
        editions: (0, digital_books_store_1.getAllDigitalEditions)(true),
        bundles: store.bundles,
    });
});
exports.adminCmsRouter.post('/books', (req, res) => {
    const body = req.body || {};
    const sku = String(body.sku || '').trim().toUpperCase();
    const slug = String(body.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
    if (!sku || !slug || !body.titleEn) {
        return res.status(400).json({ error: 'sku, slug, and titleEn are required.' });
    }
    if (body.coverImagePath && !(0, cms_store_1.isSafeAssetUrl)(body.coverImagePath)) {
        return res.status(400).json({ error: 'Invalid coverImagePath. Use https:// or relative /path.' });
    }
    if (body.samplePdfUrl && !(0, cms_store_1.isSafeAssetUrl)(body.samplePdfUrl)) {
        return res.status(400).json({ error: 'Invalid samplePdfUrl.' });
    }
    const store = (0, digital_books_store_1.loadDigitalCatalogStore)();
    if (typeof body.expectedVersion === 'number' && body.expectedVersion !== store.version) {
        return res.status(409).json({
            error: `Version conflict: expected ${body.expectedVersion}, current is ${store.version}. Refresh and try again.`,
        });
    }
    if (store.editions.some((e) => e.sku.toLowerCase() === sku.toLowerCase() || e.slug === slug)) {
        return res.status(409).json({ error: 'A book with this SKU or slug already exists.' });
    }
    const now = new Date().toISOString();
    const edition = {
        id: String(body.id || slug).trim(),
        sku,
        slug,
        examId: String(body.examId || 'upsc').trim().toLowerCase(),
        productGroupId: String(body.productGroupId || slug).trim(),
        language: String(body.language || 'en').trim().toLowerCase(),
        editionCode: String(body.editionCode || (body.language === 'hi' ? 'HI' : 'EN')).toUpperCase(),
        editionYear: Number(body.editionYear || new Date().getFullYear()),
        format: 'digital_pdf',
        mrpPaise: Math.max(0, Math.round(Number(body.mrpPaise ?? 99900))),
        pricePaise: Math.max(0, Math.round(Number(body.pricePaise ?? 14900))),
        isFree: Boolean(body.isFree || Number(body.pricePaise) === 0),
        titleEn: String(body.titleEn).trim(),
        titleHi: String(body.titleHi || body.titleEn).trim(),
        subtitleEn: String(body.subtitleEn || '').trim(),
        subtitleHi: String(body.subtitleHi || body.subtitleEn || '').trim(),
        editionLabelEn: String(body.editionLabelEn || `${String(body.language || 'en').toUpperCase()} Digital Edition`).trim(),
        editionLabelHi: String(body.editionLabelHi || body.editionLabelEn || 'डिजिटल संस्करण').trim(),
        highlightsEn: Array.isArray(body.highlightsEn) ? body.highlightsEn.map(String) : [],
        highlightsHi: Array.isArray(body.highlightsHi) ? body.highlightsHi.map(String) : [],
        coverImagePath: String(body.coverImagePath || '').trim(),
        samplePdfUrl: String(body.samplePdfUrl || '').trim(),
        samplePdfUrls: Array.isArray(body.samplePdfUrls) ? body.samplePdfUrls : [],
        previewImages: Array.isArray(body.previewImages) ? body.previewImages : [],
        pdfFilename: path_1.default.basename(String(body.pdfFilename || `${slug}.pdf`).trim()),
        pdfVersion: Number(body.pdfVersion || 1),
        pageCount: Math.max(0, Math.round(Number(body.pageCount || 0))),
        isFeatured: Boolean(body.isFeatured),
        isNew: body.isNew !== false,
        isPublished: body.isPublished !== false,
        archived: false,
        publishAt: body.publishAt || null,
        unpublishAt: body.unpublishAt || null,
        sortOrder: Number(body.sortOrder ?? store.editions.length + 1),
        contentVersion: 1,
        updatedAt: now,
    };
    store.editions.push(edition);
    store.version += 1;
    (0, digital_books_store_1.saveDigitalCatalogStore)(store);
    const cms = (0, cms_store_1.loadCmsState)();
    const rev = (0, cms_store_1.recordCmsRevision)(cms, 'books', store.editions, actorOf(req), 'CREATE_BOOK', `Created book ${sku} (${slug})`);
    return res.status(201).json({ success: true, version: store.version, booksRevision: rev, edition });
});
exports.adminCmsRouter.put('/books/:skuOrSlug', (req, res) => {
    const key = String(req.params.skuOrSlug || '').trim().toLowerCase();
    const store = (0, digital_books_store_1.loadDigitalCatalogStore)();
    if (typeof req.body?.expectedVersion === 'number' && req.body.expectedVersion !== store.version) {
        return res.status(409).json({
            error: `Version conflict: expected ${req.body.expectedVersion}, current is ${store.version}.`,
        });
    }
    const idx = store.editions.findIndex((e) => e.sku.toLowerCase() === key || e.slug.toLowerCase() === key || e.id.toLowerCase() === key);
    if (idx === -1)
        return res.status(404).json({ error: 'Book not found.' });
    const patch = req.body || {};
    if (patch.coverImagePath !== undefined && patch.coverImagePath && !(0, cms_store_1.isSafeAssetUrl)(patch.coverImagePath)) {
        return res.status(400).json({ error: 'Invalid coverImagePath.' });
    }
    if (patch.samplePdfUrl !== undefined && patch.samplePdfUrl && !(0, cms_store_1.isSafeAssetUrl)(patch.samplePdfUrl)) {
        return res.status(400).json({ error: 'Invalid samplePdfUrl.' });
    }
    const prev = store.editions[idx];
    const updated = {
        ...prev,
        ...patch,
        sku: prev.sku, // Preserve SKU so existing customer orders never break!
        id: prev.id,
        pdfFilename: patch.pdfFilename ? path_1.default.basename(String(patch.pdfFilename)) : prev.pdfFilename,
        pricePaise: patch.pricePaise !== undefined ? Math.max(0, Math.round(Number(patch.pricePaise))) : prev.pricePaise,
        mrpPaise: patch.mrpPaise !== undefined ? Math.max(0, Math.round(Number(patch.mrpPaise))) : prev.mrpPaise,
        pageCount: patch.pageCount !== undefined ? Math.max(0, Math.round(Number(patch.pageCount))) : prev.pageCount,
        contentVersion: (prev.contentVersion || 1) + 1,
        updatedAt: new Date().toISOString(),
    };
    store.editions[idx] = updated;
    store.version += 1;
    (0, digital_books_store_1.saveDigitalCatalogStore)(store);
    const cms = (0, cms_store_1.loadCmsState)();
    const rev = (0, cms_store_1.recordCmsRevision)(cms, 'books', store.editions, actorOf(req), 'UPDATE_BOOK', `Updated book ${updated.sku}`);
    return res.json({ success: true, version: store.version, booksRevision: rev, edition: updated });
});
exports.adminCmsRouter.post('/books/upload', upload.single('file'), (req, res) => {
    const file = req.file;
    const kind = String(req.body?.kind || 'pdf').toLowerCase(); // pdf | cover | sample | preview
    if (!file)
        return res.status(400).json({ error: 'No file uploaded.' });
    const safeName = path_1.default.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '-');
    const ext = path_1.default.extname(safeName).toLowerCase();
    if (kind === 'pdf' || kind === 'sample') {
        if (ext !== '.pdf' || (file.mimetype && file.mimetype !== 'application/pdf')) {
            return res.status(400).json({ error: 'Only valid PDF files are allowed.' });
        }
        const targetDir = kind === 'pdf'
            ? digital_books_store_1.DIGITAL_BOOKS_DIR
            : path_1.default.resolve(process.cwd(), '../project/public/samples/books');
        fs_1.default.mkdirSync(targetDir, { recursive: true });
        const outPath = path_1.default.join(targetDir, safeName);
        fs_1.default.writeFileSync(outPath, file.buffer);
        return res.json({
            success: true,
            filename: safeName,
            url: kind === 'sample' ? `/samples/books/${safeName}` : undefined,
            sizeBytes: file.size,
            kind,
        });
    }
    if (kind === 'cover' || kind === 'preview') {
        if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
            return res.status(400).json({ error: 'Only PNG, JPG, or WebP images are allowed.' });
        }
        const targetDir = path_1.default.resolve(process.cwd(), '../project/public/images/books');
        fs_1.default.mkdirSync(targetDir, { recursive: true });
        fs_1.default.writeFileSync(path_1.default.join(targetDir, safeName), file.buffer);
        return res.json({
            success: true,
            filename: safeName,
            url: `/images/books/${safeName}`,
            sizeBytes: file.size,
            kind,
        });
    }
    return res.status(400).json({ error: 'Invalid upload kind.' });
});
exports.adminCmsRouter.post('/bundles', (req, res) => {
    const b = req.body || {};
    if (!b.id || !b.titleEn || !Array.isArray(b.skus) || b.skus.length < 2) {
        return res.status(400).json({ error: 'id, titleEn, and at least 2 skus are required.' });
    }
    const store = (0, digital_books_store_1.loadDigitalCatalogStore)();
    const bundle = {
        id: String(b.id).trim(),
        slug: String(b.slug || b.id).trim().toLowerCase(),
        titleEn: String(b.titleEn).trim(),
        titleHi: String(b.titleHi || b.titleEn).trim(),
        descriptionEn: String(b.descriptionEn || '').trim(),
        descriptionHi: String(b.descriptionHi || '').trim(),
        skus: Array.from(new Set(b.skus.map(String))),
        bundlePricePaise: Math.max(0, Math.round(Number(b.bundlePricePaise || 0))),
        mrpPaise: Math.max(0, Math.round(Number(b.mrpPaise || 0))),
        enabled: b.enabled !== false,
        startAt: b.startAt || null,
        endAt: b.endAt || null,
    };
    const existingIdx = store.bundles.findIndex((x) => x.id === bundle.id);
    if (existingIdx >= 0)
        store.bundles[existingIdx] = bundle;
    else
        store.bundles.push(bundle);
    store.version += 1;
    (0, digital_books_store_1.saveDigitalCatalogStore)(store);
    const cms = (0, cms_store_1.loadCmsState)();
    (0, cms_store_1.recordCmsRevision)(cms, 'books', store.editions, actorOf(req), 'UPSERT_BUNDLE', `Updated bundle ${bundle.id}`);
    return res.json({ success: true, version: store.version, bundle });
});
// --- HOMEPAGE CMS ---
exports.adminCmsRouter.put('/homepage', (req, res) => {
    const sections = req.body?.sections;
    if (!Array.isArray(sections)) {
        return res.status(400).json({ error: 'sections array is required.' });
    }
    for (const s of sections) {
        if (!s?.id || !cms_store_1.SUPPORTED_SECTION_TYPES.has(s?.type)) {
            return res.status(400).json({ error: `Unsupported or missing section type: ${s?.type}` });
        }
        if (s.ctaRoute && !(0, cms_store_1.isSafeAppRouteOrUrl)(s.ctaRoute)) {
            return res.status(400).json({ error: `Unsafe ctaRoute on section ${s.id}` });
        }
        if (s.imageUrl && !(0, cms_store_1.isSafeAssetUrl)(s.imageUrl)) {
            return res.status(400).json({ error: `Unsafe imageUrl on section ${s.id}` });
        }
    }
    const cms = (0, cms_store_1.loadCmsState)();
    if (typeof req.body?.expectedRevision === 'number' && req.body.expectedRevision !== cms.versions.homepage) {
        return res.status(409).json({
            error: `Revision conflict: expected ${req.body.expectedRevision}, current is ${cms.versions.homepage}.`,
        });
    }
    cms.homepage.sections = sections;
    const rev = (0, cms_store_1.recordCmsRevision)(cms, 'homepage', cms.homepage, actorOf(req), 'UPDATE_HOMEPAGE', `Updated ${sections.length} homepage sections`);
    return res.json({ success: true, revision: rev, homepage: cms.homepage });
});
// --- EXAMS CMS ---
exports.adminCmsRouter.post('/exams', (req, res) => {
    const body = req.body || {};
    const id = String(body.id || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!id || !body.shortName) {
        return res.status(400).json({ error: 'Valid exam id and shortName are required.' });
    }
    const cms = (0, cms_store_1.loadCmsState)();
    const examEntry = {
        id,
        shortName: String(body.shortName).trim(),
        shortNameHi: body.shortNameHi ? String(body.shortNameHi).trim() : undefined,
        fullName: String(body.fullName || body.shortName).trim(),
        fullNameHi: body.fullNameHi ? String(body.fullNameHi).trim() : undefined,
        tagline: String(body.tagline || '').trim(),
        taglineHi: body.taglineHi ? String(body.taglineHi).trim() : undefined,
        badge: String(body.badge || body.shortName.toUpperCase()).trim(),
        pillLabel: String(body.pillLabel || body.shortName).trim(),
        iconUrl: body.iconUrl && (0, cms_store_1.isSafeAssetUrl)(body.iconUrl) ? String(body.iconUrl) : undefined,
        examDate: body.examDate || null,
        durationMinutes: body.durationMinutes ? Number(body.durationMinutes) : undefined,
        totalQuestions: body.totalQuestions ? Number(body.totalQuestions) : undefined,
        positiveMarks: body.positiveMarks !== undefined ? Number(body.positiveMarks) : undefined,
        negativeMarks: body.negativeMarks !== undefined ? Number(body.negativeMarks) : undefined,
        isIndividualPurchasable: Boolean(body.isIndividualPurchasable),
        pricePaise: body.pricePaise !== undefined ? Math.max(0, Math.round(Number(body.pricePaise))) : undefined,
        mrpPaise: body.mrpPaise !== undefined ? Math.max(0, Math.round(Number(body.mrpPaise))) : undefined,
        subjects: Array.isArray(body.subjects) ? body.subjects.map(String) : undefined,
        languages: Array.isArray(body.languages) ? body.languages : ['en', 'hi'],
        enabled: body.enabled !== false,
        sortOrder: Number(body.sortOrder ?? cms.exams.length),
    };
    const idx = cms.exams.findIndex((e) => e.id === id);
    if (idx >= 0)
        cms.exams[idx] = { ...cms.exams[idx], ...examEntry };
    else
        cms.exams.push(examEntry);
    const rev = (0, cms_store_1.recordCmsRevision)(cms, 'exams', cms.exams, actorOf(req), idx >= 0 ? 'UPDATE_EXAM' : 'CREATE_EXAM', `${idx >= 0 ? 'Updated' : 'Created'} exam ${id}`);
    return res.json({ success: true, examsVersion: rev, exam: examEntry });
});
// --- NOTES CMS ---
exports.adminCmsRouter.post('/notes', (req, res) => {
    const b = req.body || {};
    if (!b.id || !b.title) {
        return res.status(400).json({ error: 'id and title are required.' });
    }
    const store = (0, notes_catalog_store_1.loadNotesCatalogStore)(notes_1.DAILY_NOTES_CATALOG);
    const entry = {
        id: String(b.id).trim(),
        day: Number(b.day ?? store.items.length + 1),
        title: String(b.title).trim(),
        chapter: String(b.chapter || b.title).trim(),
        description: String(b.description || '').trim(),
        examId: String(b.examId || 'upsc').trim().toLowerCase(),
        isFreePreview: Boolean(b.isFreePreview),
        isPublished: b.isPublished !== false,
        publishAt: b.publishAt || null,
        pdfs: Array.isArray(b.pdfs) ? b.pdfs : [],
        mockTest: b.mockTest || { testId: '', filename: '', title: '', questionCount: 0, durationMinutes: 0 },
    };
    const idx = store.items.findIndex((x) => x.id === entry.id);
    if (idx >= 0)
        store.items[idx] = entry;
    else
        store.items.push(entry);
    store.version += 1;
    (0, notes_catalog_store_1.saveNotesCatalogStore)(store);
    const cms = (0, cms_store_1.loadCmsState)();
    const rev = (0, cms_store_1.recordCmsRevision)(cms, 'notes', store.items, actorOf(req), 'UPSERT_NOTE', `Updated note ${entry.id}`);
    return res.json({ success: true, notesVersion: rev, note: entry });
});
// --- APP CONFIG / FLAGS / UPDATE POLICY / BANNERS / OFFERS ---
exports.adminCmsRouter.put('/config', (req, res) => {
    const body = req.body || {};
    const cms = (0, cms_store_1.loadCmsState)();
    if (typeof body.expectedRevision === 'number' && body.expectedRevision !== cms.versions.config) {
        return res.status(409).json({
            error: `Revision conflict: expected ${body.expectedRevision}, current is ${cms.versions.config}.`,
        });
    }
    if (body.featureFlags && typeof body.featureFlags === 'object') {
        for (const [k, v] of Object.entries(body.featureFlags)) {
            cms.featureFlags[k] = Boolean(v);
        }
    }
    if (body.maintenance && typeof body.maintenance === 'object') {
        cms.maintenance = {
            enabled: Boolean(body.maintenance.enabled),
            messageEn: String(body.maintenance.messageEn || cms.maintenance.messageEn),
            messageHi: String(body.maintenance.messageHi || cms.maintenance.messageHi),
        };
    }
    if (body.updatePolicy && typeof body.updatePolicy === 'object') {
        const minB = Math.max(1, Math.round(Number(body.updatePolicy.minimumSupportedBuild ?? cms.updatePolicy.minimumSupportedBuild)));
        const latB = Math.max(minB, Math.round(Number(body.updatePolicy.latestBuild ?? cms.updatePolicy.latestBuild)));
        // Safety guard: never allow setting minimumSupportedBuild higher than latestBuild
        const url = body.updatePolicy.playStoreUrl
            ? String(body.updatePolicy.playStoreUrl).trim()
            : cms.updatePolicy.playStoreUrl;
        if (!(0, cms_store_1.isSafeAssetUrl)(url)) {
            return res.status(400).json({ error: 'playStoreUrl must be a valid https:// URL.' });
        }
        cms.updatePolicy = {
            ...cms.updatePolicy,
            ...body.updatePolicy,
            minimumSupportedBuild: minB,
            latestBuild: latB,
            playStoreUrl: url,
        };
    }
    if (Array.isArray(body.banners)) {
        for (const b of body.banners) {
            if (b.ctaRoute && !(0, cms_store_1.isSafeAppRouteOrUrl)(b.ctaRoute)) {
                return res.status(400).json({ error: `Unsafe banner ctaRoute: ${b.ctaRoute}` });
            }
        }
        cms.banners = body.banners;
        cms.versions.banners += 1;
    }
    if (Array.isArray(body.offers)) {
        cms.offers = body.offers;
        cms.versions.offers += 1;
    }
    const rev = (0, cms_store_1.recordCmsRevision)(cms, 'config', {
        featureFlags: cms.featureFlags,
        maintenance: cms.maintenance,
        updatePolicy: cms.updatePolicy,
        banners: cms.banners,
        offers: cms.offers,
    }, actorOf(req), 'UPDATE_CONFIG', 'Updated remote app config / flags / update policy');
    return res.json({
        success: true,
        configVersion: rev,
        featureFlags: cms.featureFlags,
        maintenance: cms.maintenance,
        updatePolicy: cms.updatePolicy,
        banners: cms.banners,
        offers: cms.offers,
    });
});
// --- ROLLBACK ---
exports.adminCmsRouter.post('/rollback/:resource/:revision', (req, res) => {
    const resource = req.params.resource;
    const targetRev = Number(req.params.revision);
    const cms = (0, cms_store_1.loadCmsState)();
    const list = cms.history[resource] || [];
    const snap = list.find((h) => h.revision === targetRev);
    if (!snap) {
        return res.status(404).json({ error: `Revision ${targetRev} not found for ${resource}.` });
    }
    if (resource === 'homepage') {
        cms.homepage = snap.data;
    }
    else if (resource === 'exams') {
        cms.exams = snap.data;
    }
    else if (resource === 'config') {
        if (snap.data?.featureFlags)
            cms.featureFlags = snap.data.featureFlags;
        if (snap.data?.maintenance)
            cms.maintenance = snap.data.maintenance;
        if (snap.data?.updatePolicy)
            cms.updatePolicy = snap.data.updatePolicy;
        if (Array.isArray(snap.data?.banners))
            cms.banners = snap.data.banners;
        if (Array.isArray(snap.data?.offers))
            cms.offers = snap.data.offers;
    }
    else if (resource === 'books') {
        const store = (0, digital_books_store_1.loadDigitalCatalogStore)();
        store.editions = snap.data;
        store.version += 1;
        (0, digital_books_store_1.saveDigitalCatalogStore)(store);
    }
    else if (resource === 'notes') {
        const store = (0, notes_catalog_store_1.loadNotesCatalogStore)(notes_1.DAILY_NOTES_CATALOG);
        store.items = snap.data;
        store.version += 1;
        (0, notes_catalog_store_1.saveNotesCatalogStore)(store);
    }
    else {
        return res.status(400).json({ error: `Rollback not supported for resource: ${resource}` });
    }
    const nextRev = (0, cms_store_1.recordCmsRevision)(cms, resource, snap.data, actorOf(req), 'ROLLBACK', `Rolled back ${resource} to revision ${targetRev}`);
    return res.json({ success: true, resource, rolledBackTo: targetRev, newRevision: nextRev });
});
// --- MANUAL VERSION BUMP (e.g. after tests_json ingestion) ---
exports.adminCmsRouter.post('/bump/:resource', (req, res) => {
    const resource = req.params.resource;
    const valid = ['config', 'books', 'exams', 'notes', 'tests', 'homepage', 'banners', 'offers'];
    if (!valid.includes(resource)) {
        return res.status(400).json({ error: 'Invalid resource name.' });
    }
    const rev = (0, cms_store_1.bumpCmsVersion)(resource, req.body?.summary || `Manual bump for ${resource}`, actorOf(req));
    return res.json({ success: true, resource, revision: rev });
});
//# sourceMappingURL=app-config.js.map