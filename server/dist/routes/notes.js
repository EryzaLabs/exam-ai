"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DAILY_NOTES_CATALOG = void 0;
const express_1 = require("express");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const auth_1 = require("../middleware/auth");
const free_test_session_1 = require("../services/free-test-session");
const router = (0, express_1.Router)();
const NOTES_PDF_DIR = [
    path_1.default.resolve(process.cwd(), 'data/notes_pdfs'),
    path_1.default.resolve(process.cwd(), 'server/data/notes_pdfs'),
    path_1.default.resolve(__dirname, '../../data/notes_pdfs'),
    path_1.default.resolve(__dirname, '../../../server/data/notes_pdfs'),
].find((p) => fs_1.default.existsSync(p)) || path_1.default.resolve(__dirname, '../../data/notes_pdfs');
exports.DAILY_NOTES_CATALOG = [
    {
        id: 'day1_rte_2009',
        day: 1,
        title: 'Day 1: RTE Act 2009 — Admissions & School Obligations',
        chapter: 'Right to Education (RTE) Act, 2009',
        description: 'Handwritten-style comprehensive study notes (English & Hindi) covering Sec. 3, Sec. 4, 25% EWS/DG floor (Sec. 12(1)(c)), Sec. 16 detention rules, SMC norms, and 2026 Supreme Court updates.',
        isFreePreview: true,
        pdfs: [
            {
                id: 'day1_rte_notes_en',
                label: 'Day 1 Study Notes (English PDF)',
                language: 'English',
                filename: 'day1_rte_act_2009_notes.pdf',
                pages: 14,
                kind: 'notes',
            },
            {
                id: 'day1_rte_notes_hi',
                label: 'Day 1 Study Notes (Hindi PDF)',
                language: 'Hindi',
                filename: 'day1_rte_act_2009_notes_hindi.pdf',
                pages: 4,
                kind: 'notes',
            },
            {
                id: 'day1_rte_mcqs_en',
                label: 'Day 1 Practice MCQs — 64 Qs with Reasons (English PDF)',
                language: 'English',
                filename: 'day1_rte_act_2009_mcqs.pdf',
                pages: 10,
                kind: 'mcqs',
            },
        ],
        mockTest: {
            testId: 'notes_day1_rte_act_2009_mock',
            filename: 'notes_mocks/day1_rte_act_2009_mock.json',
            title: 'Day 1: RTE Act 2009 • Chapterwise Mock (64 Qs)',
            questionCount: 64,
            durationMinutes: 70,
        },
    },
    {
        id: 'day2_nep_2020',
        day: 2,
        title: 'Day 2: NEP 2020 & 5+3+3+4 School Structure',
        chapter: 'National Education Policy (NEP) 2020',
        description: 'Complete study notes & 30 UPSC Principal/VP level chapterwise bilingual MCQs with detailed explanations covering Foundational, Preparatory, Middle & Secondary stages, FLN, PARAKH & CBSE reforms.',
        isFreePreview: false,
        pdfs: [
            {
                id: 'day2_nep_notes_en',
                label: 'Day 2 Study Notes (English PDF)',
                language: 'English',
                filename: 'day2_nep_2020_notes_english.pdf',
                pages: 30,
                kind: 'notes',
            },
            {
                id: 'day2_nep_notes_hi',
                label: 'Day 2 Study Notes (Hindi PDF)',
                language: 'Hindi',
                filename: 'day2_nep_2020_notes_hindi.pdf',
                pages: 32,
                kind: 'notes',
            },
            {
                id: 'day2_nep_mcqs_en',
                label: 'Day 2 Practice Set (English PDF)',
                language: 'English',
                filename: 'day2_nep_2020_mcqs_english.pdf',
                pages: 11,
                kind: 'mcqs',
            },
            {
                id: 'day2_nep_mcqs_hi',
                label: 'Day 2 Practice Set (Hindi PDF)',
                language: 'Hindi',
                filename: 'day2_nep_2020_mcqs_hindi.pdf',
                pages: 10,
                kind: 'mcqs',
            },
        ],
        mockTest: {
            testId: 'notes_day2_nep_2020_mock',
            filename: 'notes_mocks/day2_nep_2020_structure_mock.json',
            title: 'Day 2: NEP 2020 & 5+3+3+4 Structure • Chapterwise Mock (30 Qs)',
            questionCount: 30,
            durationMinutes: 35,
        },
    },
    {
        id: 'day3_eval_safal',
        day: 3,
        title: 'Day 3: Educational Evaluation, PARAKH & SAFAL',
        chapter: 'Educational Evaluation & Assessment (SAFAL)',
        description: 'Complete 14-page notes in English & Hindi on Test vs Measurement vs Evaluation, Norm/Criterion/Ipsative grading, SAFAL KSA 2025-26, PARAKH Rashtriya Sarvekshan, and exam traps.',
        isFreePreview: false,
        pdfs: [
            {
                id: 'day3_eval_notes_en',
                label: 'Day 3 Study Notes (English PDF)',
                language: 'English',
                filename: 'day3_educational_evaluation_safal_english.pdf',
                pages: 14,
                kind: 'notes',
            },
            {
                id: 'day3_eval_notes_hi',
                label: 'Day 3 Study Notes (Hindi PDF)',
                language: 'Hindi',
                filename: 'day3_educational_evaluation_safal_hindi.pdf',
                pages: 14,
                kind: 'notes',
            },
        ],
        mockTest: {
            testId: 'notes_day3_eval_safal_mock',
            filename: 'notes_mocks/day3_educational_evaluation_safal_mock.json',
            title: 'Day 3: Educational Evaluation & SAFAL • Chapterwise Mock (30 Qs)',
            questionCount: 30,
            durationMinutes: 35,
        },
    },
    {
        id: 'day4_csmop_2022',
        day: 4,
        title: 'Day 4: Office Procedure & CSMOP 2022 (Noting & Drafting)',
        chapter: 'Central Secretariat Manual of Office Procedure (16th Ed.)',
        description: 'Complete 16-chapter notes in English & Hindi on CSMOP 2022 (16th Edition): dak/receipts, noting & drafting, 23 communication forms, file management, record retention (A/B/C), eOffice & security.',
        isFreePreview: false,
        pdfs: [
            {
                id: 'day4_csmop_notes_en',
                label: 'Day 4 Study Notes (English PDF)',
                language: 'English',
                filename: 'day4_csmop_office_procedure_english.pdf',
                pages: 19,
                kind: 'notes',
            },
            {
                id: 'day4_csmop_notes_hi',
                label: 'Day 4 Study Notes (Hindi PDF)',
                language: 'Hindi',
                filename: 'day4_csmop_office_procedure_hindi.pdf',
                pages: 17,
                kind: 'notes',
            },
        ],
        mockTest: {
            testId: 'notes_day4_csmop_office_procedure_mock',
            filename: 'notes_mocks/day4_csmop_office_procedure_mock.json',
            title: 'Day 4: CSMOP & Office Procedure • Chapterwise Mock (72 Qs)',
            questionCount: 72,
            durationMinutes: 75,
        },
    },
    {
        id: 'day5_ccs_ltc_1988',
        day: 5,
        title: 'Day 5: CCS (LTC) Rules, 1988 — Complete Rules 1–19',
        chapter: 'Central Civil Services (Leave Travel Concession) Rules, 1988',
        description: 'Complete bilingual notes & 40-question chapterwise mock covering Rules 1–19, 2026–2029 Block, DoPT Consolidated O.M. (30.04.2024), DoPT FAQs (01.07.2025), Vande Bharat / Tejas Rajdhani (14.01.2025), 3 ATAs, Special Dispensation till 25.09.2028, Advance & Leave Encashment.',
        isFreePreview: false,
        pdfs: [
            {
                id: 'day5_ltc_notes_en',
                label: 'Day 5 Study Notes (English PDF)',
                language: 'English',
                filename: 'day5_ccs_ltc_rules_english.pdf',
                pages: 10,
                kind: 'notes',
            },
            {
                id: 'day5_ltc_notes_hi',
                label: 'Day 5 Study Notes (Hindi PDF)',
                language: 'Hindi',
                filename: 'day5_ccs_ltc_rules_hindi.pdf',
                pages: 8,
                kind: 'notes',
            },
        ],
        mockTest: {
            testId: 'notes_day5_ccs_ltc_rules_mock',
            filename: 'notes_mocks/day5_ccs_ltc_rules_mock.json',
            title: 'Day 5: CCS (LTC) Rules, 1988 • Chapterwise Mock (40 Qs)',
            questionCount: 40,
            durationMinutes: 45,
        },
    },
    {
        id: 'day6_rti_act_2005',
        day: 6,
        title: 'Day 6: RTI Act, 2005 — Sections 1–31, Exemptions & Appeals',
        chapter: 'Right to Information (RTI) Act, 2005',
        description: 'Complete bilingual notes & 50-question chapterwise mock covering Sections 2(f)/(h)/(j), Proactive Disclosure u/s 4(1)(b), Timelines (30d / 48h / 35d / 40d), Exemptions u/s 8(1)(a)–(j), 2019 Amendment, Appeals u/s 19, Penalties u/s 20 & Principal as PIO.',
        isFreePreview: false,
        pdfs: [
            {
                id: 'day6_rti_notes_en',
                label: 'Day 6 Study Notes (English PDF)',
                language: 'English',
                filename: 'day6_rti_act_2005_english.pdf',
                pages: 4,
                kind: 'notes',
            },
            {
                id: 'day6_rti_notes_hi',
                label: 'Day 6 Study Notes (Hindi PDF)',
                language: 'Hindi',
                filename: 'day6_rti_act_2005_hindi.pdf',
                pages: 3,
                kind: 'notes',
            },
        ],
        mockTest: {
            testId: 'notes_day6_rti_act_2005_mock',
            filename: 'notes_mocks/day6_rti_act_2005_mock.json',
            title: 'Day 6: RTI Act, 2005 • Chapterwise Mock (50 Qs)',
            questionCount: 50,
            durationMinutes: 55,
        },
    },
];
// GET /api/notes - List daily notes PDFs & chapterwise mocks
router.get('/', auth_1.optionalAuth, async (req, res) => {
    try {
        const access = await (0, free_test_session_1.getSubscriptionAccess)(req.authUid);
        return res.json({
            success: true,
            isSubscribed: access.active,
            isLegacySubscriber: Boolean(access.isLegacySubscriber),
            hasNotesAccess: access.hasNotesAccess || Boolean(req.isAdmin),
            hasFullMocks: access.hasFullMocks || Boolean(req.isAdmin),
            hasVideoLectures: access.hasVideoLectures || Boolean(req.isAdmin),
            planId: access.planId || null,
            items: exports.DAILY_NOTES_CATALOG,
        });
    }
    catch (error) {
        console.error('Error listing daily notes:', error);
        return res.status(500).json({ error: error.message || 'Failed to load daily notes' });
    }
});
// GET /api/notes/pdf/:filename - Stream rebranded PDF (inline view or download)
router.get('/pdf/:filename', auth_1.optionalAuth, async (req, res) => {
    try {
        const filename = req.params.filename;
        if (!filename || !/^[a-zA-Z0-9._-]+\.pdf$/.test(filename)) {
            return res.status(400).json({ error: 'Invalid PDF filename' });
        }
        const filePath = path_1.default.resolve(NOTES_PDF_DIR, filename);
        if (!filePath.startsWith(path_1.default.resolve(NOTES_PDF_DIR) + path_1.default.sep) || !fs_1.default.existsSync(filePath)) {
            return res.status(404).json({ error: 'PDF not found' });
        }
        const isFreePreview = filename === 'day1_rte_act_2009_notes.pdf' ||
            filename === 'day1_rte_act_2009_notes_hindi.pdf' ||
            filename === 'day1_rte_act_2009_mcqs.pdf';
        if (!isFreePreview && !req.isAdmin) {
            const access = await (0, free_test_session_1.getSubscriptionAccess)(req.authUid);
            if (!access.hasNotesAccess) {
                return res.status(403).json({
                    error: 'Daily PDF & Chapterwise Notes Pass (₹49/month) required to view this PDF.',
                    code: 'NOTES_SUBSCRIPTION_REQUIRED',
                });
            }
        }
        const download = req.query.download === '1';
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${filename}"`);
        return fs_1.default.createReadStream(filePath).pipe(res);
    }
    catch (error) {
        console.error('Error serving PDF:', error);
        return res.status(500).json({ error: error.message || 'Failed to serve PDF' });
    }
});
exports.default = router;
//# sourceMappingURL=notes.js.map