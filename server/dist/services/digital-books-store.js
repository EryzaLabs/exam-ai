"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DIGITAL_BOOK_EDITIONS = exports.DIGITAL_BOOKS_DIR = exports.SEED_DIGITAL_BOOK_BUNDLES = exports.SEED_DIGITAL_BOOK_EDITIONS = exports.DIGITAL_BOOK_PRICE_PAISE = exports.DIGITAL_BOOK_MRP_PAISE = void 0;
exports.loadDigitalCatalogStore = loadDigitalCatalogStore;
exports.saveDigitalCatalogStore = saveDigitalCatalogStore;
exports.getAllDigitalEditions = getAllDigitalEditions;
exports.getActiveDigitalBundles = getActiveDigitalBundles;
exports.getDigitalEdition = getDigitalEdition;
exports.calculateDigitalOrderTotalPaise = calculateDigitalOrderTotalPaise;
exports.loadDigitalOrders = loadDigitalOrders;
exports.saveDigitalOrders = saveDigitalOrders;
exports.syncDigitalOrderToFirestore = syncDigitalOrderToFirestore;
exports.signDigitalAccessToken = signDigitalAccessToken;
exports.verifyDigitalAccessToken = verifyDigitalAccessToken;
exports.getDigitalPdfPath = getDigitalPdfPath;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const firebase_admin_1 = require("../firebase-admin");
// Legacy defaults kept ONLY for backward-compatible response fields & initial seeding
exports.DIGITAL_BOOK_MRP_PAISE = 99900;
exports.DIGITAL_BOOK_PRICE_PAISE = 14900;
exports.SEED_DIGITAL_BOOK_EDITIONS = [
    {
        id: 'upsc-principal-2027-en',
        sku: 'ASTRA-DIGITAL-EN',
        slug: 'english',
        examId: 'upsc',
        productGroupId: 'upsc-principal-2027',
        language: 'en',
        editionCode: 'EN',
        editionYear: 2027,
        format: 'digital_pdf',
        mrpPaise: exports.DIGITAL_BOOK_MRP_PAISE,
        pricePaise: exports.DIGITAL_BOOK_PRICE_PAISE,
        isFree: false,
        titleEn: 'Astra Principal & VP Compact Revision Guide 2027 (Digital PDF)',
        titleHi: 'अस्त्रा प्रधानाचार्य एवं उप-प्रधानाचार्य कॉम्पैक्ट रिवीजन गाइड 2027 (अंग्रेज़ी PDF)',
        subtitleEn: 'Best for fast, focused revision — includes a complete 10-Day Study Plan covering Education Policy, Pedagogy, Administration, Service Rules & Finance.',
        subtitleHi: 'तेज़ और सटीक रिवीजन के लिए सर्वोत्तम — 10-दिवसीय अध्ययन योजना के साथ संपूर्ण शिक्षा नीति, शिक्षाशास्त्र, प्रशासन, सेवा नियम और वित्त।',
        editionLabelEn: 'English Digital Edition',
        editionLabelHi: 'अंग्रेज़ी डिजिटल संस्करण',
        highlightsEn: [
            'Instant PDF download right after payment',
            'Includes structured 10-Day Revision Study Plan',
            '300 compact, exam-focused pages (2027 Edition)',
            'Works on phone, tablet, laptop & print-friendly',
            'One-time ₹149 payment — lifetime access in My Books',
        ],
        highlightsHi: [
            'भुगतान के तुरंत बाद PDF डाउनलोड',
            'व्यवस्थित 10-दिवसीय रिवीजन अध्ययन योजना शामिल',
            '300 कॉम्पैक्ट, परीक्षा-केंद्रित पृष्ठ (2027 संस्करण)',
            'मोबाइल, टैबलेट और लैपटॉप पर पढ़ सकते हैं',
            'एक बार ₹149 — My Books में आजीवन एक्सेस',
        ],
        coverImagePath: '/images/books/astra-principal-english-2027.webp',
        samplePdfUrl: '/samples/books/astra-principal-english-2027-sample.pdf',
        samplePdfUrls: [
            {
                id: 'rte-1p',
                labelEn: 'Free Sample: RTE Act Revision Sheet',
                labelHi: 'मुफ़्त सैंपल: RTE अधिनियम रिवीजन शीट',
                url: '/samples/books/astra-principal-english-2027-sample.pdf',
                pageCount: 1,
            },
            {
                id: 'me-4p',
                labelEn: 'Chapter Sample: Measurement & Evaluation',
                labelHi: 'अध्याय नमूना: मापन एवं मूल्यांकन',
                url: '/samples/books/astra-measurement-eval-english-sample.pdf',
                pageCount: 4,
            },
        ],
        previewImages: [
            { url: '/images/books/index-en-1.webp', labelEn: 'Revision Plan', labelHi: 'रिवीजन योजना' },
            { url: '/images/books/index-en-2.webp', labelEn: 'Chapters 01–21', labelHi: 'अध्याय 01–21' },
            { url: '/images/books/index-en-3.webp', labelEn: 'Chapters 22–42 & Mocks', labelHi: 'अध्याय 22–42 व मॉक' },
        ],
        pdfFilename: 'astra-principal-english-2027.pdf',
        pdfVersion: 1,
        pageCount: 300,
        isFeatured: true,
        isNew: false,
        isPublished: true,
        archived: false,
        sortOrder: 1,
        contentVersion: 1,
    },
    {
        id: 'upsc-principal-2027-hi',
        sku: 'ASTRA-DIGITAL-HI',
        slug: 'hindi',
        examId: 'upsc',
        productGroupId: 'upsc-principal-2027',
        language: 'hi',
        editionCode: 'HI',
        editionYear: 2027,
        format: 'digital_pdf',
        mrpPaise: exports.DIGITAL_BOOK_MRP_PAISE,
        pricePaise: exports.DIGITAL_BOOK_PRICE_PAISE,
        isFree: false,
        titleEn: 'अस्त्रा प्रधानाचार्य एवं उप-प्रधानाचार्य कॉम्पैक्ट रिवीजन गाइड 2027 (हिंदी PDF)',
        titleHi: 'अस्त्रा प्रधानाचार्य एवं उप-प्रधानाचार्य कॉम्पैक्ट रिवीजन गाइड 2027 (हिंदी PDF)',
        subtitleEn: 'तेज़ और सटीक रिवीजन के लिए सर्वोत्तम — 10-दिवसीय अध्ययन योजना के साथ संपूर्ण शिक्षा नीति, शिक्षाशास्त्र, प्रशासन, सेवा नियम और वित्त।',
        subtitleHi: 'तेज़ और सटीक रिवीजन के लिए सर्वोत्तम — 10-दिवसीय अध्ययन योजना के साथ संपूर्ण शिक्षा नीति, शिक्षाशास्त्र, प्रशासन, सेवा नियम और वित्त।',
        editionLabelEn: 'Hindi Digital Edition',
        editionLabelHi: 'हिंदी डिजिटल संस्करण',
        highlightsEn: [
            'Instant PDF download right after payment',
            'Includes structured 10-Day Revision Study Plan',
            '299 compact, exam-focused pages (2027 Edition)',
            'Clean Hindi typography — phone, tablet & laptop ready',
            'One-time ₹149 payment — lifetime access in My Books',
        ],
        highlightsHi: [
            'भुगतान के तुरंत बाद PDF डाउनलोड',
            'व्यवस्थित 10-दिवसीय रिवीजन अध्ययन योजना शामिल',
            '299 कॉम्पैक्ट, परीक्षा-केंद्रित पृष्ठ (2027 संस्करण)',
            'स्पष्ट हिंदी फ़ॉन्ट — मोबाइल, टैबलेट और लैपटॉप पर उपयोगी',
            'एक बार ₹149 — My Books में आजीवन एक्सेस',
        ],
        coverImagePath: '/images/books/astra-principal-hindi-2027.webp',
        samplePdfUrl: '/samples/books/astra-principal-hindi-2027-sample.pdf',
        samplePdfUrls: [
            {
                id: 'rte-1p-hi',
                labelEn: 'Free Sample: RTE Act Revision Sheet',
                labelHi: 'मुफ़्त सैंपल: RTE अधिनियम रिवीजन शीट',
                url: '/samples/books/astra-principal-hindi-2027-sample.pdf',
                pageCount: 1,
            },
            {
                id: 'me-4p-hi',
                labelEn: 'Chapter Sample: Measurement & Evaluation',
                labelHi: 'अध्याय नमूना: मापन एवं मूल्यांकन',
                url: '/samples/books/astra-measurement-eval-hindi-sample.pdf',
                pageCount: 4,
            },
        ],
        previewImages: [
            { url: '/images/books/index-hi-1.webp', labelEn: 'Revision Plan', labelHi: 'रिवीजन योजना' },
            { url: '/images/books/index-hi-2.webp', labelEn: 'Chapters 01–21', labelHi: 'अध्याय 01–21' },
            { url: '/images/books/index-hi-3.webp', labelEn: 'Chapters 22–42 & Mocks', labelHi: 'अध्याय 22–42 व मॉक' },
        ],
        pdfFilename: 'astra-principal-hindi-2027.pdf',
        pdfVersion: 1,
        pageCount: 299,
        isFeatured: true,
        isNew: false,
        isPublished: true,
        archived: false,
        sortOrder: 2,
        contentVersion: 1,
    },
    {
        id: 'upessc-principal-2027-en',
        sku: 'ASTRA-UPESSC-EN',
        slug: 'upessc-english',
        examId: 'uppsc',
        productGroupId: 'upessc-principal-2027',
        language: 'en',
        editionCode: 'EN',
        editionYear: 2027,
        format: 'digital_pdf',
        mrpPaise: exports.DIGITAL_BOOK_MRP_PAISE,
        pricePaise: exports.DIGITAL_BOOK_PRICE_PAISE,
        isFree: false,
        titleEn: 'UPESSC Principal — Intermediate Colleges Revision Handbook (Expanded English PDF)',
        titleHi: 'UPESSC प्रधानाचार्य — इंटरमीडिएट कॉलेज रिवीजन हैंडबुक (विस्तृत अंग्रेज़ी PDF)',
        subtitleEn: 'Expanded 2026–27 Uttar Pradesh edition covering UPESSC Principal syllabus, administration, education policy, service rules & pedagogy in depth.',
        subtitleHi: 'उत्तर प्रदेश 2026–27 विस्तृत संस्करण — UPESSC प्रधानाचार्य पाठ्यक्रम, प्रशासन, शिक्षा नीति, सेवा नियम और शिक्षाशास्त्र।',
        editionLabelEn: 'UPESSC English (Expanded)',
        editionLabelHi: 'UPESSC अंग्रेज़ी (विस्तृत)',
        highlightsEn: [
            'Instant PDF download right after payment',
            '306 expanded, exam-focused pages (UPESSC 2026–27)',
            'Covers Intermediate Colleges Principal syllabus in full',
            'Works on phone, tablet, laptop & print-friendly',
            'One-time ₹149 payment — lifetime access in My Books',
        ],
        highlightsHi: [
            'भुगतान के तुरंत बाद PDF डाउनलोड',
            '306 विस्तृत, परीक्षा-केंद्रित पृष्ठ (UPESSC 2026–27)',
            'इंटरमीडिएट कॉलेज प्रधानाचार्य पाठ्यक्रम का पूर्ण कवरेज',
            'मोबाइल, टैबलेट और लैपटॉप पर पढ़ सकते हैं',
            'एक बार ₹149 — My Books में आजीवन एक्सेस',
        ],
        coverImagePath: '/images/books/astra-upessc-principal-english.webp',
        samplePdfUrl: '/samples/books/astra-upessc-principal-english-sample.pdf',
        samplePdfUrls: [
            {
                id: 'upessc-en-sample',
                labelEn: 'Free Sample Pages (4 pp)',
                labelHi: 'मुफ़्त सैंपल पृष्ठ (4 पृष्ठ)',
                url: '/samples/books/astra-upessc-principal-english-sample.pdf',
                pageCount: 4,
            },
        ],
        previewImages: [
            { url: '/images/books/index-upessc-en-1.webp', labelEn: 'Preview Page 1', labelHi: 'पृष्ठ 1' },
            { url: '/images/books/index-upessc-en-2.webp', labelEn: 'Preview Page 2', labelHi: 'पृष्ठ 2' },
            { url: '/images/books/index-upessc-en-3.webp', labelEn: 'Preview Page 3', labelHi: 'पृष्ठ 3' },
        ],
        pdfFilename: 'astra-upessc-principal-english.pdf',
        pdfVersion: 1,
        pageCount: 306,
        isFeatured: true,
        isNew: true,
        isPublished: true,
        archived: false,
        sortOrder: 3,
        contentVersion: 1,
    },
    {
        id: 'upessc-principal-2027-hi',
        sku: 'ASTRA-UPESSC-HI',
        slug: 'upessc-hindi',
        examId: 'uppsc',
        productGroupId: 'upessc-principal-2027',
        language: 'hi',
        editionCode: 'HI',
        editionYear: 2027,
        format: 'digital_pdf',
        mrpPaise: exports.DIGITAL_BOOK_MRP_PAISE,
        pricePaise: exports.DIGITAL_BOOK_PRICE_PAISE,
        isFree: false,
        titleEn: 'UPESSC प्रधानाचार्य — इंटरमीडिएट कॉलेज त्वरित पुनरावृत्ति पुस्तक (विस्तृत हिन्दी PDF)',
        titleHi: 'UPESSC प्रधानाचार्य — इंटरमीडिएट कॉलेज त्वरित पुनरावृत्ति पुस्तक (विस्तृत हिन्दी PDF)',
        subtitleEn: 'Expanded 2026–27 Uttar Pradesh Hindi edition covering UPESSC Principal syllabus, administration, education policy, service rules & pedagogy.',
        subtitleHi: 'उत्तर प्रदेश 2026–27 विस्तृत हिन्दी संस्करण — UPESSC प्रधानाचार्य पाठ्यक्रम, प्रशासन, शिक्षा नीति, सेवा नियम और शिक्षाशास्त्र।',
        editionLabelEn: 'UPESSC Hindi (Expanded)',
        editionLabelHi: 'UPESSC हिन्दी (विस्तृत)',
        highlightsEn: [
            'Instant PDF download right after payment',
            '308 expanded, exam-focused pages (UPESSC 2026–27)',
            'Clean Hindi typography — phone, tablet & laptop ready',
            'Covers Intermediate Colleges Principal syllabus in full',
            'One-time ₹149 payment — lifetime access in My Books',
        ],
        highlightsHi: [
            'भुगतान के तुरंत बाद PDF डाउनलोड',
            '308 विस्तृत, परीक्षा-केंद्रित पृष्ठ (UPESSC 2026–27)',
            'स्पष्ट हिंदी फ़ॉन्ट — मोबाइल, टैबलेट और लैपटॉप पर उपयोगी',
            'इंटरमीडिएट कॉलेज प्रधानाचार्य पाठ्यक्रम का पूर्ण कवरेज',
            'एक बार ₹149 — My Books में आजीवन एक्सेस',
        ],
        coverImagePath: '/images/books/astra-upessc-principal-hindi.webp',
        samplePdfUrl: '/samples/books/astra-upessc-principal-hindi-sample.pdf',
        samplePdfUrls: [
            {
                id: 'upessc-hi-sample',
                labelEn: 'Free Sample Pages (4 pp)',
                labelHi: 'मुफ़्त सैंपल पृष्ठ (4 पृष्ठ)',
                url: '/samples/books/astra-upessc-principal-hindi-sample.pdf',
                pageCount: 4,
            },
        ],
        previewImages: [
            { url: '/images/books/index-upessc-hi-1.webp', labelEn: 'Preview Page 1', labelHi: 'पृष्ठ 1' },
            { url: '/images/books/index-upessc-hi-2.webp', labelEn: 'Preview Page 2', labelHi: 'पृष्ठ 2' },
            { url: '/images/books/index-upessc-hi-3.webp', labelEn: 'Preview Page 3', labelHi: 'पृष्ठ 3' },
        ],
        pdfFilename: 'astra-upessc-principal-hindi.pdf',
        pdfVersion: 1,
        pageCount: 308,
        isFeatured: true,
        isNew: true,
        isPublished: true,
        archived: false,
        sortOrder: 4,
        contentVersion: 1,
    },
];
exports.SEED_DIGITAL_BOOK_BUNDLES = [
    {
        id: 'upsc-principal-both-2027',
        slug: 'upsc-principal-combo',
        titleEn: 'UPSC Principal English + Hindi Combo',
        titleHi: 'UPSC प्रधानाचार्य अंग्रेज़ी + हिंदी कॉम्बो',
        descriptionEn: 'Both English (300 pp) & Hindi (299 pp) 2027 Digital PDFs.',
        descriptionHi: 'अंग्रेज़ी (300 पृष्ठ) और हिंदी (299 पृष्ठ) दोनों 2027 डिजिटल PDF।',
        skus: ['ASTRA-DIGITAL-EN', 'ASTRA-DIGITAL-HI'],
        bundlePricePaise: 29800,
        mrpPaise: 199800,
        enabled: true,
    },
    {
        id: 'upessc-principal-both-2027',
        slug: 'upessc-principal-combo',
        titleEn: 'UPESSC Principal English + Hindi Combo',
        titleHi: 'UPESSC प्रधानाचार्य अंग्रेज़ी + हिन्दी कॉम्बो',
        descriptionEn: 'Both UPESSC Expanded English (306 pp) & Hindi (308 pp) PDFs.',
        descriptionHi: 'UPESSC विस्तृत अंग्रेज़ी (306 पृष्ठ) और हिन्दी (308 पृष्ठ) दोनों PDF।',
        skus: ['ASTRA-UPESSC-EN', 'ASTRA-UPESSC-HI'],
        bundlePricePaise: 29800,
        mrpPaise: 199800,
        enabled: true,
    },
];
exports.DIGITAL_BOOKS_DIR = path_1.default.resolve(process.cwd(), 'data/digital_books');
const CATALOG_FILE = path_1.default.resolve(process.cwd(), 'data/digital_books_catalog.json');
const ORDERS_FILE = path_1.default.resolve(process.cwd(), 'data/digital_book_orders.json');
let catalogCache = null;
let catalogMtimeMs = 0;
function loadDigitalCatalogStore() {
    try {
        if (fs_1.default.existsSync(CATALOG_FILE)) {
            const stat = fs_1.default.statSync(CATALOG_FILE);
            if (catalogCache && stat.mtimeMs === catalogMtimeMs) {
                return catalogCache;
            }
            const parsed = JSON.parse(fs_1.default.readFileSync(CATALOG_FILE, 'utf-8'));
            if (parsed && Array.isArray(parsed.editions)) {
                const store = {
                    schemaVersion: parsed.schemaVersion || 1,
                    version: typeof parsed.version === 'number' ? parsed.version : 1,
                    updatedAt: parsed.updatedAt || new Date().toISOString(),
                    editions: parsed.editions,
                    bundles: Array.isArray(parsed.bundles) ? parsed.bundles : [],
                };
                catalogCache = store;
                catalogMtimeMs = stat.mtimeMs;
                return store;
            }
        }
    }
    catch (err) {
        console.warn('[DigitalBooks] Failed to load catalog JSON, seeding defaults:', err?.message);
    }
    const seeded = {
        schemaVersion: 1,
        version: 1,
        updatedAt: new Date().toISOString(),
        editions: exports.SEED_DIGITAL_BOOK_EDITIONS.map((e) => ({ ...e, updatedAt: new Date().toISOString() })),
        bundles: exports.SEED_DIGITAL_BOOK_BUNDLES.map((b) => ({ ...b })),
    };
    saveDigitalCatalogStore(seeded);
    return seeded;
}
function saveDigitalCatalogStore(store) {
    store.updatedAt = new Date().toISOString();
    fs_1.default.mkdirSync(path_1.default.dirname(CATALOG_FILE), { recursive: true });
    const tmp = `${CATALOG_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs_1.default.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf-8');
    fs_1.default.renameSync(tmp, CATALOG_FILE);
    try {
        catalogCache = store;
        catalogMtimeMs = fs_1.default.statSync(CATALOG_FILE).mtimeMs;
    }
    catch {
        catalogCache = store;
    }
}
function getAllDigitalEditions(includeUnpublished = false) {
    const store = loadDigitalCatalogStore();
    const nowMs = Date.now();
    const list = store.editions.filter((ed) => {
        if (includeUnpublished)
            return true;
        if (ed.archived || ed.isPublished === false)
            return false;
        if (ed.publishAt && nowMs < new Date(ed.publishAt).getTime())
            return false;
        if (ed.unpublishAt && nowMs > new Date(ed.unpublishAt).getTime())
            return false;
        return true;
    });
    return list.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}
function getActiveDigitalBundles() {
    const store = loadDigitalCatalogStore();
    const nowMs = Date.now();
    return store.bundles.filter((b) => {
        if (!b.enabled)
            return false;
        if (b.startAt && nowMs < new Date(b.startAt).getTime())
            return false;
        if (b.endAt && nowMs > new Date(b.endAt).getTime())
            return false;
        return true;
    });
}
// Keep backward-compatible export pointing dynamically at live catalog
exports.DIGITAL_BOOK_EDITIONS = exports.SEED_DIGITAL_BOOK_EDITIONS;
/**
 * Strict lookup — NEVER falls back to another product if unknown!
 */
function getDigitalEdition(skuOrSlugOrId, includeUnpublished = false) {
    const key = String(skuOrSlugOrId || '').trim().toLowerCase();
    if (!key)
        return undefined;
    const store = loadDigitalCatalogStore();
    return store.editions.find((e) => {
        if (!includeUnpublished && (e.archived || e.isPublished === false)) {
            return false;
        }
        return (e.sku.toLowerCase() === key ||
            e.slug.toLowerCase() === key ||
            e.id.toLowerCase() === key);
    });
}
/**
 * Server-side authoritative pricing calculator for digital books & bundles.
 * Never trusts client-supplied amounts!
 */
function calculateDigitalOrderTotalPaise(requestedSkus, bundleId) {
    const uniqueSkus = Array.from(new Set(requestedSkus.map((s) => String(s || '').trim()).filter(Boolean)));
    if (uniqueSkus.length === 0) {
        return { valid: false, error: 'At least one book SKU is required.', skus: [], amountPaise: 0, bundleApplied: null };
    }
    const resolved = [];
    for (const sku of uniqueSkus) {
        const ed = getDigitalEdition(sku, false);
        if (!ed) {
            return { valid: false, error: `Unknown or unavailable book SKU: ${sku}`, skus: [], amountPaise: 0, bundleApplied: null };
        }
        resolved.push(ed);
    }
    const canonicalSkus = resolved.map((e) => e.sku);
    // Check explicit bundleId first
    if (bundleId) {
        const bundle = getActiveDigitalBundles().find((b) => b.id === bundleId);
        if (bundle) {
            const bSet = new Set(bundle.skus);
            if (bSet.size === canonicalSkus.length && canonicalSkus.every((s) => bSet.has(s))) {
                return {
                    valid: true,
                    skus: canonicalSkus,
                    amountPaise: Math.max(0, bundle.bundlePricePaise),
                    bundleApplied: bundle.id,
                };
            }
        }
    }
    // Auto-apply an active bundle ONLY when selected SKUs match the bundle's exact set
    for (const bundle of getActiveDigitalBundles()) {
        const bSet = new Set(bundle.skus);
        if (bSet.size === canonicalSkus.length && canonicalSkus.every((s) => bSet.has(s))) {
            const sumIndividual = resolved.reduce((acc, ed) => acc + (ed.isFree ? 0 : ed.pricePaise), 0);
            if (bundle.bundlePricePaise < sumIndividual) {
                return {
                    valid: true,
                    skus: canonicalSkus,
                    amountPaise: Math.max(0, bundle.bundlePricePaise),
                    bundleApplied: bundle.id,
                };
            }
        }
    }
    // Default: sum each book's individual authoritative price
    const total = resolved.reduce((acc, ed) => acc + (ed.isFree ? 0 : ed.pricePaise), 0);
    return {
        valid: true,
        skus: canonicalSkus,
        amountPaise: Math.max(0, total),
        bundleApplied: null,
    };
}
function loadDigitalOrders() {
    try {
        if (!fs_1.default.existsSync(ORDERS_FILE))
            return {};
        const parsed = JSON.parse(fs_1.default.readFileSync(ORDERS_FILE, 'utf-8'));
        return parsed && typeof parsed === 'object' ? parsed : {};
    }
    catch {
        return {};
    }
}
function saveDigitalOrders(orders) {
    fs_1.default.mkdirSync(path_1.default.dirname(ORDERS_FILE), { recursive: true });
    const tmp = `${ORDERS_FILE}.tmp`;
    fs_1.default.writeFileSync(tmp, JSON.stringify(orders, null, 2), 'utf-8');
    fs_1.default.renameSync(tmp, ORDERS_FILE);
}
async function syncDigitalOrderToFirestore(order) {
    try {
        const db = (0, firebase_admin_1.getFirestoreAdmin)();
        if (!db)
            return;
        await db.collection('digital_book_orders').doc(order.id).set(order, { merge: true });
    }
    catch (err) {
        console.warn('[DigitalBooks] Firestore sync failed:', err?.message || err);
    }
}
function getTokenSecret() {
    return (process.env.BOOK_ORDER_TOKEN_SECRET ||
        process.env.RAZORPAY_KEY_SECRET ||
        process.env.ADMIN_SECRET ||
        'astra-digital-book-secret-change-me');
}
function signDigitalAccessToken(orderId) {
    return crypto_1.default
        .createHmac('sha256', getTokenSecret())
        .update(`digital-book:${orderId}`)
        .digest('hex');
}
function verifyDigitalAccessToken(orderId, token) {
    if (!orderId || !token)
        return false;
    const expected = signDigitalAccessToken(orderId);
    const a = Buffer.from(expected, 'utf-8');
    const b = Buffer.from(String(token), 'utf-8');
    if (a.length !== b.length)
        return false;
    return crypto_1.default.timingSafeEqual(a, b);
}
/**
 * Resolves the private PDF path on disk for an order download.
 * Uses includeUnpublished=true so existing paying customers ALWAYS keep
 * access even if a book is later archived or unpublished!
 */
function getDigitalPdfPath(sku) {
    const ed = getDigitalEdition(sku, true);
    if (!ed)
        return null;
    const fullPath = path_1.default.join(exports.DIGITAL_BOOKS_DIR, path_1.default.basename(ed.pdfFilename));
    if (!fullPath.startsWith(exports.DIGITAL_BOOKS_DIR + path_1.default.sep))
        return null;
    return fs_1.default.existsSync(fullPath) ? fullPath : null;
}
//# sourceMappingURL=digital-books-store.js.map