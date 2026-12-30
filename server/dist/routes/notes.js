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
const notes_catalog_store_1 = require("../services/notes-catalog-store");
const cms_store_1 = require("../services/cms-store");
const router = (0, express_1.Router)();
const NOTES_PDF_DIR = [
    path_1.default.resolve(process.cwd(), 'data/notes_pdfs'),
    path_1.default.resolve(process.cwd(), 'server/data/notes_pdfs'),
    path_1.default.resolve(__dirname, '../../data/notes_pdfs'),
    path_1.default.resolve(__dirname, '../../../server/data/notes_pdfs'),
].find((p) => fs_1.default.existsSync(p)) || path_1.default.resolve(__dirname, '../../data/notes_pdfs');
exports.DAILY_NOTES_CATALOG = [
    {
        "id": "day1_rte_act_2009",
        "day": 1,
        "title": "Day 1: RTE Act 2009 (Admissions, Teachers, SMC & Rules)",
        "chapter": "RTE Act 2009 (Admissions, Teachers, SMC & Rules)",
        "description": "Bilingual study notes (English & Hindi PDFs) + 64-question chapterwise mock on RTE Act 2009 (Admissions, Teachers, SMC & Rules).",
        "isFreePreview": true,
        "pdfs": [
            {
                "id": "day1_notes_en",
                "label": "Day 1 Study Notes (English PDF)",
                "language": "English",
                "filename": "day1_rte_act_2009_english.pdf",
                "pages": 29,
                "kind": "notes"
            },
            {
                "id": "day1_notes_hi",
                "label": "Day 1 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day1_rte_act_2009_hindi.pdf",
                "pages": 15,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day1_rte_act_2009_mock",
            "filename": "notes_mocks/day1_rte_act_2009_mock.json",
            "title": "Day 1: RTE Act 2009 (Admissions, Teachers, SMC & Rules) • Chapterwise Mock (64 Qs)",
            "questionCount": 64,
            "durationMinutes": 70
        }
    },
    {
        "id": "day2_nep_stages",
        "day": 2,
        "title": "Day 2: NEP 2020 · Stages and curriculum",
        "chapter": "NEP 2020 · Stages and curriculum",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on NEP 2020 · Stages and curriculum.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day2_notes_en",
                "label": "Day 2 Study Notes (English PDF)",
                "language": "English",
                "filename": "day2_nep_stages_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day2_notes_hi",
                "label": "Day 2 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day2_nep_stages_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day2_nep_stages_mock",
            "filename": "notes_mocks/day2_nep_stages_mock.json",
            "title": "Day 2: NEP 2020 · Stages and curriculum • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day3_nep_governance",
        "day": 3,
        "title": "Day 3: NEP 2020 · Assessment, teachers and governance",
        "chapter": "NEP 2020 · Assessment, teachers and governance",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on NEP 2020 · Assessment, teachers and governance.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day3_notes_en",
                "label": "Day 3 Study Notes (English PDF)",
                "language": "English",
                "filename": "day3_nep_governance_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day3_notes_hi",
                "label": "Day 3 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day3_nep_governance_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day3_nep_governance_mock",
            "filename": "notes_mocks/day3_nep_governance_mock.json",
            "title": "Day 3: NEP 2020 · Assessment, teachers and governance • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day4_ccs_conduct",
        "day": 4,
        "title": "Day 4: CCS (Conduct) Rules, 1964",
        "chapter": "CCS (Conduct) Rules, 1964",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on CCS (Conduct) Rules, 1964.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day4_notes_en",
                "label": "Day 4 Study Notes (English PDF)",
                "language": "English",
                "filename": "day4_ccs_conduct_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day4_notes_hi",
                "label": "Day 4 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day4_ccs_conduct_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day4_ccs_conduct_mock",
            "filename": "notes_mocks/day4_ccs_conduct_mock.json",
            "title": "Day 4: CCS (Conduct) Rules, 1964 • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day5_ccs_cca",
        "day": 5,
        "title": "Day 5: CCS (CCA) Rules, 1965",
        "chapter": "CCS (CCA) Rules, 1965",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on CCS (CCA) Rules, 1965.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day5_notes_en",
                "label": "Day 5 Study Notes (English PDF)",
                "language": "English",
                "filename": "day5_ccs_cca_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day5_notes_hi",
                "label": "Day 5 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day5_ccs_cca_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day5_ccs_cca_mock",
            "filename": "notes_mocks/day5_ccs_cca_mock.json",
            "title": "Day 5: CCS (CCA) Rules, 1965 • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day6_delhi_school_education",
        "day": 6,
        "title": "Day 6: Delhi School Education Act & Rules, 1973",
        "chapter": "Delhi School Education Act & Rules, 1973",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on Delhi School Education Act & Rules, 1973.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day6_notes_en",
                "label": "Day 6 Study Notes (English PDF)",
                "language": "English",
                "filename": "day6_delhi_school_education_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day6_notes_hi",
                "label": "Day 6 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day6_delhi_school_education_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day6_delhi_school_education_mock",
            "filename": "notes_mocks/day6_delhi_school_education_mock.json",
            "title": "Day 6: Delhi School Education Act & Rules, 1973 • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day7_review_days_1_6",
        "day": 7,
        "title": "Day 7: Cumulative review · Days 1–6",
        "chapter": "Cumulative review · Days 1–6",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on Cumulative review · Days 1–6.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day7_notes_en",
                "label": "Day 7 Study Notes (English PDF)",
                "language": "English",
                "filename": "day7_review_days_1_6_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day7_notes_hi",
                "label": "Day 7 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day7_review_days_1_6_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day7_review_days_1_6_mock",
            "filename": "notes_mocks/day7_review_days_1_6_mock.json",
            "title": "Day 7: Cumulative review · Days 1–6 • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day8_constitution",
        "day": 8,
        "title": "Day 8: Constitution and education",
        "chapter": "Constitution and education",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on Constitution and education.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day8_notes_en",
                "label": "Day 8 Study Notes (English PDF)",
                "language": "English",
                "filename": "day8_constitution_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day8_notes_hi",
                "label": "Day 8 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day8_constitution_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day8_constitution_mock",
            "filename": "notes_mocks/day8_constitution_mock.json",
            "title": "Day 8: Constitution and education • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day9_fr_leave",
        "day": 9,
        "title": "Day 9: Fundamental Rules and CCS Leave Rules, 1972",
        "chapter": "Fundamental Rules and CCS Leave Rules, 1972",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on Fundamental Rules and CCS Leave Rules, 1972.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day9_notes_en",
                "label": "Day 9 Study Notes (English PDF)",
                "language": "English",
                "filename": "day9_fr_leave_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day9_notes_hi",
                "label": "Day 9 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day9_fr_leave_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day9_fr_leave_mock",
            "filename": "notes_mocks/day9_fr_leave_mock.json",
            "title": "Day 9: Fundamental Rules and CCS Leave Rules, 1972 • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day10_rti",
        "day": 10,
        "title": "Day 10: Right to Information Act, 2005",
        "chapter": "Right to Information Act, 2005",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on Right to Information Act, 2005.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day10_notes_en",
                "label": "Day 10 Study Notes (English PDF)",
                "language": "English",
                "filename": "day10_rti_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day10_notes_hi",
                "label": "Day 10 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day10_rti_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day10_rti_mock",
            "filename": "notes_mocks/day10_rti_mock.json",
            "title": "Day 10: Right to Information Act, 2005 • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day11_gfr",
        "day": 11,
        "title": "Day 11: GFR 2017 · Financial powers and procurement",
        "chapter": "GFR 2017 · Financial powers and procurement",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on GFR 2017 · Financial powers and procurement.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day11_notes_en",
                "label": "Day 11 Study Notes (English PDF)",
                "language": "English",
                "filename": "day11_gfr_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day11_notes_hi",
                "label": "Day 11 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day11_gfr_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day11_gfr_mock",
            "filename": "notes_mocks/day11_gfr_mock.json",
            "title": "Day 11: GFR 2017 · Financial powers and procurement • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day12_inclusion",
        "day": 12,
        "title": "Day 12: Inclusive education and POCSO",
        "chapter": "Inclusive education and POCSO",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on Inclusive education and POCSO.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day12_notes_en",
                "label": "Day 12 Study Notes (English PDF)",
                "language": "English",
                "filename": "day12_inclusion_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day12_notes_hi",
                "label": "Day 12 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day12_inclusion_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day12_inclusion_mock",
            "filename": "notes_mocks/day12_inclusion_mock.json",
            "title": "Day 12: Inclusive education and POCSO • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day13_ncf_samagra",
        "day": 13,
        "title": "Day 13: NCF-SE 2023 and Samagra Shiksha",
        "chapter": "NCF-SE 2023 and Samagra Shiksha",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on NCF-SE 2023 and Samagra Shiksha.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day13_notes_en",
                "label": "Day 13 Study Notes (English PDF)",
                "language": "English",
                "filename": "day13_ncf_samagra_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day13_notes_hi",
                "label": "Day 13 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day13_ncf_samagra_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day13_ncf_samagra_mock",
            "filename": "notes_mocks/day13_ncf_samagra_mock.json",
            "title": "Day 13: NCF-SE 2023 and Samagra Shiksha • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day14_review_8_13",
        "day": 14,
        "title": "Day 14: Review · Days 8–13",
        "chapter": "Review · Days 8–13",
        "description": "Bilingual study notes (English & Hindi PDFs) + 48-question chapterwise mock on Review · Days 8–13.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day14_notes_en",
                "label": "Day 14 Study Notes (English PDF)",
                "language": "English",
                "filename": "day14_review_8_13_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day14_notes_hi",
                "label": "Day 14 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day14_review_8_13_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day14_review_8_13_mock",
            "filename": "notes_mocks/day14_review_8_13_mock.json",
            "title": "Day 14: Review · Days 8–13 • Chapterwise Mock (48 Qs)",
            "questionCount": 48,
            "durationMinutes": 48
        }
    },
    {
        "id": "day15_development",
        "day": 15,
        "title": "Day 15: Child development and learning theories",
        "chapter": "Child development and learning theories",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on Child development and learning theories.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day15_notes_en",
                "label": "Day 15 Study Notes (English PDF)",
                "language": "English",
                "filename": "day15_development_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day15_notes_hi",
                "label": "Day 15 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day15_development_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day15_development_mock",
            "filename": "notes_mocks/day15_development_mock.json",
            "title": "Day 15: Child development and learning theories • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day16_pedagogy",
        "day": 16,
        "title": "Day 16: Pedagogy and teaching methods",
        "chapter": "Pedagogy and teaching methods",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on Pedagogy and teaching methods.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day16_notes_en",
                "label": "Day 16 Study Notes (English PDF)",
                "language": "English",
                "filename": "day16_pedagogy_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day16_notes_hi",
                "label": "Day 16 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day16_pedagogy_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day16_pedagogy_mock",
            "filename": "notes_mocks/day16_pedagogy_mock.json",
            "title": "Day 16: Pedagogy and teaching methods • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day17_assessment",
        "day": 17,
        "title": "Day 17: Assessment and evaluation",
        "chapter": "Assessment and evaluation",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on Assessment and evaluation.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day17_notes_en",
                "label": "Day 17 Study Notes (English PDF)",
                "language": "English",
                "filename": "day17_assessment_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day17_notes_hi",
                "label": "Day 17 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day17_assessment_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day17_assessment_mock",
            "filename": "notes_mocks/day17_assessment_mock.json",
            "title": "Day 17: Assessment and evaluation • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day18_leadership",
        "day": 18,
        "title": "Day 18: School leadership and management",
        "chapter": "School leadership and management",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on School leadership and management.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day18_notes_en",
                "label": "Day 18 Study Notes (English PDF)",
                "language": "English",
                "filename": "day18_leadership_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day18_notes_hi",
                "label": "Day 18 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day18_leadership_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day18_leadership_mock",
            "filename": "notes_mocks/day18_leadership_mock.json",
            "title": "Day 18: School leadership and management • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day19_teacher_education",
        "day": 19,
        "title": "Day 19: Teacher education · NCTE and NCFTE",
        "chapter": "Teacher education · NCTE and NCFTE",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on Teacher education · NCTE and NCFTE.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day19_notes_en",
                "label": "Day 19 Study Notes (English PDF)",
                "language": "English",
                "filename": "day19_teacher_education_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day19_notes_hi",
                "label": "Day 19 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day19_teacher_education_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day19_teacher_education_mock",
            "filename": "notes_mocks/day19_teacher_education_mock.json",
            "title": "Day 19: Teacher education · NCTE and NCFTE • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day20_ccs_pension",
        "day": 20,
        "title": "Day 20: CCS (Pension) Rules, 2021",
        "chapter": "CCS (Pension) Rules, 2021",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on CCS (Pension) Rules, 2021.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day20_notes_en",
                "label": "Day 20 Study Notes (English PDF)",
                "language": "English",
                "filename": "day20_ccs_pension_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day20_notes_hi",
                "label": "Day 20 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day20_ccs_pension_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day20_ccs_pension_mock",
            "filename": "notes_mocks/day20_ccs_pension_mock.json",
            "title": "Day 20: CCS (Pension) Rules, 2021 • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day21_review_15_20",
        "day": 21,
        "title": "Day 21: Review · Days 15–20",
        "chapter": "Review · Days 15–20",
        "description": "Bilingual study notes (English & Hindi PDFs) + 48-question chapterwise mock on Review · Days 15–20.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day21_notes_en",
                "label": "Day 21 Study Notes (English PDF)",
                "language": "English",
                "filename": "day21_review_15_20_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day21_notes_hi",
                "label": "Day 21 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day21_review_15_20_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day21_review_15_20_mock",
            "filename": "notes_mocks/day21_review_15_20_mock.json",
            "title": "Day 21: Review · Days 15–20 • Chapterwise Mock (48 Qs)",
            "questionCount": 48,
            "durationMinutes": 48
        }
    },
    {
        "id": "day22_education_policy",
        "day": 22,
        "title": "Day 22: Sectional · Education and policy",
        "chapter": "Sectional · Education and policy",
        "description": "Bilingual study notes (English & Hindi PDFs) + 60-question chapterwise mock on Sectional · Education and policy.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day22_notes_en",
                "label": "Day 22 Study Notes (English PDF)",
                "language": "English",
                "filename": "day22_education_policy_notes_english.pdf",
                "pages": 16,
                "kind": "notes"
            },
            {
                "id": "day22_notes_hi",
                "label": "Day 22 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day22_education_policy_notes_hindi.pdf",
                "pages": 16,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day22_education_policy_mock",
            "filename": "notes_mocks/day22_education_policy_mock.json",
            "title": "Day 22: Sectional · Education and policy • Chapterwise Mock (60 Qs)",
            "questionCount": 60,
            "durationMinutes": 60
        }
    },
    {
        "id": "day23_service_matters",
        "day": 23,
        "title": "Day 23: Sectional · Service matters",
        "chapter": "Sectional · Service matters",
        "description": "Bilingual study notes (English & Hindi PDFs) + 60-question chapterwise mock on Sectional · Service matters.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day23_notes_en",
                "label": "Day 23 Study Notes (English PDF)",
                "language": "English",
                "filename": "day23_service_matters_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day23_notes_hi",
                "label": "Day 23 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day23_service_matters_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day23_service_matters_mock",
            "filename": "notes_mocks/day23_service_matters_mock.json",
            "title": "Day 23: Sectional · Service matters • Chapterwise Mock (60 Qs)",
            "questionCount": 60,
            "durationMinutes": 60
        }
    },
    {
        "id": "day24_full_mock_1",
        "day": 24,
        "title": "Day 24: Full mock 1",
        "chapter": "Full mock 1",
        "description": "Bilingual study notes (English & Hindi PDFs) + 120-question chapterwise mock on Full mock 1.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day24_notes_en",
                "label": "Day 24 Study Notes (English PDF)",
                "language": "English",
                "filename": "day24_full_mock_1_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day24_notes_hi",
                "label": "Day 24 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day24_full_mock_1_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day24_full_mock_1_mock",
            "filename": "notes_mocks/day24_full_mock_1_mock.json",
            "title": "Day 24: Full mock 1 • Chapterwise Mock (120 Qs)",
            "questionCount": 120,
            "durationMinutes": 120
        }
    },
    {
        "id": "day25_full_mock_2",
        "day": 25,
        "title": "Day 25: Full mock 2",
        "chapter": "Full mock 2",
        "description": "Bilingual study notes (English & Hindi PDFs) + 120-question chapterwise mock on Full mock 2.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day25_notes_en",
                "label": "Day 25 Study Notes (English PDF)",
                "language": "English",
                "filename": "day25_full_mock_2_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day25_notes_hi",
                "label": "Day 25 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day25_full_mock_2_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day25_full_mock_2_mock",
            "filename": "notes_mocks/day25_full_mock_2_mock.json",
            "title": "Day 25: Full mock 2 • Chapterwise Mock (120 Qs)",
            "questionCount": 120,
            "durationMinutes": 120
        }
    },
    {
        "id": "day26_full_mock_3",
        "day": 26,
        "title": "Day 26: Full mock 3",
        "chapter": "Full mock 3",
        "description": "Bilingual study notes (English & Hindi PDFs) + 120-question chapterwise mock on Full mock 3.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day26_notes_en",
                "label": "Day 26 Study Notes (English PDF)",
                "language": "English",
                "filename": "day26_full_mock_3_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day26_notes_hi",
                "label": "Day 26 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day26_full_mock_3_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day26_full_mock_3_mock",
            "filename": "notes_mocks/day26_full_mock_3_mock.json",
            "title": "Day 26: Full mock 3 • Chapterwise Mock (120 Qs)",
            "questionCount": 120,
            "durationMinutes": 120
        }
    },
    {
        "id": "day27_full_mock_4",
        "day": 27,
        "title": "Day 27: Full mock 4",
        "chapter": "Full mock 4",
        "description": "Bilingual study notes (English & Hindi PDFs) + 120-question chapterwise mock on Full mock 4.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day27_notes_en",
                "label": "Day 27 Study Notes (English PDF)",
                "language": "English",
                "filename": "day27_full_mock_4_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day27_notes_hi",
                "label": "Day 27 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day27_full_mock_4_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day27_full_mock_4_mock",
            "filename": "notes_mocks/day27_full_mock_4_mock.json",
            "title": "Day 27: Full mock 4 • Chapterwise Mock (120 Qs)",
            "questionCount": 120,
            "durationMinutes": 120
        }
    },
    {
        "id": "day28_full_mock_5",
        "day": 28,
        "title": "Day 28: Full mock 5",
        "chapter": "Full mock 5",
        "description": "Bilingual study notes (English & Hindi PDFs) + 120-question chapterwise mock on Full mock 5.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day28_notes_en",
                "label": "Day 28 Study Notes (English PDF)",
                "language": "English",
                "filename": "day28_full_mock_5_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day28_notes_hi",
                "label": "Day 28 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day28_full_mock_5_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day28_full_mock_5_mock",
            "filename": "notes_mocks/day28_full_mock_5_mock.json",
            "title": "Day 28: Full mock 5 • Chapterwise Mock (120 Qs)",
            "questionCount": 120,
            "durationMinutes": 120
        }
    },
    {
        "id": "day29_full_mock_6",
        "day": 29,
        "title": "Day 29: Full mock 6",
        "chapter": "Full mock 6",
        "description": "Bilingual study notes (English & Hindi PDFs) + 120-question chapterwise mock on Full mock 6.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day29_notes_en",
                "label": "Day 29 Study Notes (English PDF)",
                "language": "English",
                "filename": "day29_full_mock_6_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day29_notes_hi",
                "label": "Day 29 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day29_full_mock_6_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day29_full_mock_6_mock",
            "filename": "notes_mocks/day29_full_mock_6_mock.json",
            "title": "Day 29: Full mock 6 • Chapterwise Mock (120 Qs)",
            "questionCount": 120,
            "durationMinutes": 120
        }
    },
    {
        "id": "day30_final_review",
        "day": 30,
        "title": "Day 30: Final revision · Weak topics",
        "chapter": "Final revision · Weak topics",
        "description": "Bilingual study notes (English & Hindi PDFs) + 24-question chapterwise mock on Final revision · Weak topics.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day30_notes_en",
                "label": "Day 30 Study Notes (English PDF)",
                "language": "English",
                "filename": "day30_final_review_notes_english.pdf",
                "pages": 12,
                "kind": "notes"
            },
            {
                "id": "day30_notes_hi",
                "label": "Day 30 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day30_final_review_notes_hindi.pdf",
                "pages": 12,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "notes_day30_final_review_mock",
            "filename": "notes_mocks/day30_final_review_mock.json",
            "title": "Day 30: Final revision · Weak topics • Chapterwise Mock (24 Qs)",
            "questionCount": 24,
            "durationMinutes": 26
        }
    },
    {
        "id": "day31_statistics_school_heads",
        "day": 31,
        "title": "Day 31: Statistics for School Heads (Educational Measurement & Aptitude)",
        "chapter": "Statistics in Education (M, SD, p & D, r & SEM)",
        "description": "Bilingual 15-page study notes (English & Hindi PDFs) covering Mean, SD, Item Analysis (p & D), Reliability & SEM, plus 20-question practice mock.",
        "isFreePreview": false,
        "pdfs": [
            {
                "id": "day31_notes_en",
                "label": "Day 31 Study Notes (English PDF)",
                "language": "English",
                "filename": "day31_statistics_notes_english.pdf",
                "pages": 15,
                "kind": "notes"
            },
            {
                "id": "day31_notes_hi",
                "label": "Day 31 Study Notes (Hindi PDF)",
                "language": "Hindi",
                "filename": "day31_statistics_notes_hindi.pdf",
                "pages": 15,
                "kind": "notes"
            }
        ],
        "mockTest": {
            "testId": "statistics_in_education_test_1",
            "filename": "topic_wise/statistics_in_education_test_1.json",
            "title": "Day 31: Statistics in Education • Practice Mock (20 Qs)",
            "questionCount": 20,
            "durationMinutes": 24
        }
    }
];
// GET /api/notes - List daily notes PDFs & chapterwise mocks
router.get('/', auth_1.optionalAuth, async (req, res) => {
    try {
        const access = await (0, free_test_session_1.getSubscriptionAccess)(req.authUid);
        const examId = String(req.query.examId || '').trim().toLowerCase() || undefined;
        const store = (0, notes_catalog_store_1.loadNotesCatalogStore)(exports.DAILY_NOTES_CATALOG);
        const cms = (0, cms_store_1.loadCmsState)();
        const items = (0, notes_catalog_store_1.getPublishedNotes)(exports.DAILY_NOTES_CATALOG, examId);
        return res.json({
            success: true,
            notesVersion: Math.max(store.version || 1, cms.versions.notes || 1),
            isSubscribed: access.active,
            isLegacySubscriber: Boolean(access.isLegacySubscriber),
            hasNotesAccess: access.hasNotesAccess || Boolean(req.isAdmin),
            hasFullMocks: access.hasFullMocks || Boolean(req.isAdmin),
            hasVideoLectures: access.hasVideoLectures || Boolean(req.isAdmin),
            planId: access.planId || null,
            items,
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
        const isFreePreview = filename === 'day1_rte_act_2009_english.pdf' ||
            filename === 'day1_rte_act_2009_hindi.pdf' ||
            filename === 'day1_rte_act_2009_notes.pdf' ||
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