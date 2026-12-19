"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GradingValidationError = void 0;
exports.markFreeSamplePapers = markFreeSamplePapers;
exports.stripAnswerKeysFromPaper = stripAnswerKeysFromPaper;
exports.gradeSubmittedPaper = gradeSubmittedPaper;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
/**
 * Designates the first 2 papers per exam track (full_mocks, topic_wise, tgt, pgt)
 * as free sample papers so guests can try 2 tests without signing up.
 */
function markFreeSamplePapers(catalog) {
    const counts = {
        full_mocks: 0,
        topic_wise: 0,
        uppsc: 0,
        tgt: 0,
        pgt: 0,
    };
    const freeSet = new Set();
    for (const item of catalog) {
        const fn = item.filename || '';
        if (item.isAlwaysFree ||
            item.isFree ||
            item.price === 0 ||
            fn === 'uppsc/uppcs_prelims_2026_gs1.json') {
            item.isFreeSample = true;
            freeSet.add(fn);
            continue;
        }
        let bucket = null;
        if (fn.startsWith('full_mocks/'))
            bucket = 'full_mocks';
        else if (fn.startsWith('topic_wise/'))
            bucket = 'topic_wise';
        else if (fn.startsWith('uppsc/'))
            bucket = 'uppsc';
        else if (fn.startsWith('tgt_pgt/')) {
            bucket = item.series === 'pgt' || fn.includes('pgt_') ? 'pgt' : 'tgt';
        }
        if (bucket && counts[bucket] < 2) {
            counts[bucket]++;
            item.isFreeSample = true;
            freeSet.add(fn);
        }
        else {
            item.isFreeSample = false;
        }
    }
    return freeSet;
}
function sanitizeQuestion(q) {
    if (!q || typeof q !== 'object')
        return q;
    const clone = { ...q };
    delete clone.ai_generated;
    delete clone.correct_answer;
    delete clone.correctAnswer;
    delete clone.correctOption;
    delete clone.correct_option;
    delete clone.answer;
    delete clone.explanation;
    delete clone.explanation_english;
    delete clone.explanation_hindi;
    delete clone.key_concepts;
    delete clone.key_facts;
    if (clone.en && typeof clone.en === 'object') {
        const enCopy = { ...clone.en };
        delete enCopy.correct_answer;
        delete enCopy.answer;
        delete enCopy.explanation;
        clone.en = enCopy;
    }
    if (clone.hn && typeof clone.hn === 'object') {
        const hnCopy = { ...clone.hn };
        delete hnCopy.correct_answer;
        delete hnCopy.answer;
        delete hnCopy.explanation;
        clone.hn = hnCopy;
    }
    return clone;
}
let quarantinedSetCache = null;
function getQuarantinedKeys() {
    if (quarantinedSetCache)
        return quarantinedSetCache;
    const set = new Set();
    try {
        const candidates = [
            path_1.default.resolve(process.cwd(), 'data/quarantined_questions.json'),
            path_1.default.resolve(__dirname, '../../data/quarantined_questions.json'),
            path_1.default.resolve(__dirname, '../../../data/quarantined_questions.json'),
        ];
        for (const p of candidates) {
            if (fs_1.default.existsSync(p)) {
                const parsed = JSON.parse(fs_1.default.readFileSync(p, 'utf8'));
                for (const item of parsed.items || []) {
                    if (item?.paper && item?.id) {
                        set.add(`${item.paper}::${item.id}`);
                    }
                }
                break;
            }
        }
    }
    catch { }
    quarantinedSetCache = set;
    return set;
}
function isMalformedEmptyStem(q) {
    const en = String(q?.en?.value || q?.question_english || q?.question || '').trim();
    const hi = String(q?.hn?.value || q?.question_hindi || '').trim();
    if (en.length < 10 && hi.length < 10)
        return true;
    if (/^(q\.?\s*\d+|\d+\.?)$/i.test(en) && hi.length < 10)
        return true;
    if (/^(q\.?\s*\d+|\d+\.?)$/i.test(hi) && en.length < 10)
        return true;
    const opts = Array.isArray(q?.options_english)
        ? q.options_english
        : Array.isArray(q?.options_hindi)
            ? q.options_hindi
            : Array.isArray(q?.options)
                ? q.options
                : null;
    if (opts && (opts.length < 4 || opts.some((o) => !String(o ?? '').trim()))) {
        return true;
    }
    return false;
}
function normalizeAndFilterQuestions(questions, filename, seenIds = new Set()) {
    const quarantined = getQuarantinedKeys();
    const out = [];
    questions.forEach((q, idx) => {
        const rawId = String(q?._id || q?.question_id || q?.id || `q_${idx + 1}`);
        if (filename && quarantined.has(`${filename}::${rawId}`))
            return;
        if (q?.needs_repair === true)
            return;
        if (isMalformedEmptyStem(q))
            return;
        let uniqueId = rawId;
        if (seenIds.has(uniqueId)) {
            uniqueId = `${rawId}__dup_${idx}`;
        }
        seenIds.add(uniqueId);
        const cloned = { ...q };
        if (cloned._id !== undefined)
            cloned._id = uniqueId;
        if (cloned.id !== undefined)
            cloned.id = uniqueId;
        if (cloned.question_id !== undefined)
            cloned.question_id = uniqueId;
        if (cloned._id === undefined && cloned.id === undefined)
            cloned._id = uniqueId;
        out.push(cloned);
    });
    return out;
}
/**
 * Strips all answer keys and explanations before sending a paper to a test-taker,
 * filters quarantined empty-stem questions, and disambiguates duplicate question IDs.
 */
function stripAnswerKeysFromPaper(rawPaper, filename) {
    if (!rawPaper || typeof rawPaper !== 'object')
        return rawPaper;
    const copy = { ...rawPaper };
    const seenIds = new Set();
    if (Array.isArray(copy.sections)) {
        copy.sections = copy.sections.map((sec) => ({
            ...sec,
            questions: Array.isArray(sec.questions)
                ? normalizeAndFilterQuestions(sec.questions, filename, seenIds).map(sanitizeQuestion)
                : sec.questions,
        }));
    }
    if (Array.isArray(copy.questions)) {
        copy.questions = normalizeAndFilterQuestions(copy.questions, filename, seenIds).map(sanitizeQuestion);
    }
    return copy;
}
function resolveCorrectAnswerIndex(q, optionsCount) {
    const raw = q?.ai_generated?.english?.correct_answer ??
        q?.ai_generated?.hindi?.correct_answer ??
        q?.correct_answer ??
        q?.correctAnswer ??
        q?.correctOption ??
        q?.answer;
    if (typeof raw === 'string') {
        const trimmed = raw.trim().toLowerCase();
        const labels = ['a', 'b', 'c', 'd', 'e', 'f'];
        const idx = labels.indexOf(trimmed);
        if (idx !== -1 && idx < Math.max(optionsCount, 4))
            return idx;
        const num = parseInt(trimmed, 10);
        if (!Number.isNaN(num) && num >= 1 && num <= Math.max(optionsCount, 4)) {
            return num - 1;
        }
        const letterMatch = trimmed.match(/^(?:option\s*)?\(?([a-f])\)?/i);
        if (letterMatch) {
            const lIdx = labels.indexOf(letterMatch[1].toLowerCase());
            if (lIdx !== -1)
                return lIdx;
        }
        return 0;
    }
    if (typeof raw === 'number' && Number.isFinite(raw)) {
        if (raw >= 1 && raw <= Math.max(optionsCount, 4))
            return raw - 1;
        if (raw >= 0 && raw < Math.max(optionsCount, 4))
            return raw;
    }
    return 0;
}
class GradingValidationError extends Error {
    constructor(message) {
        super(message);
        this.name = 'GradingValidationError';
    }
}
exports.GradingValidationError = GradingValidationError;
function gradeSubmittedPaper(params) {
    const { paperData, filename, answers, timeTakenSeconds = 0 } = params;
    const isTopic = filename.includes('topic_wise');
    const isDsssb = filename.includes('tgt_pgt');
    const isUpessc = (filename.startsWith('uppsc/') && !filename.includes('uppcs_prelims')) ||
        paperData?.examBoard === 'UPESSC';
    const defaultPos = isUpessc ? 3.0 : isTopic ? 2.0 : isDsssb ? 1.0 : 2.5;
    const defaultNeg = isUpessc ? 1.0 : isTopic ? 0.67 : isDsssb ? 0.25 : 0.833;
    const sections = [];
    const seenIds = new Set();
    if (Array.isArray(paperData?.sections) && paperData.sections.length > 0) {
        paperData.sections.forEach((sec, sIdx) => {
            sections.push({
                id: sec._id || sec.id || `sec_${sIdx + 1}`,
                title: sec.title || sec.section_name || `Section ${sIdx + 1}`,
                questions: Array.isArray(sec.questions)
                    ? normalizeAndFilterQuestions(sec.questions, filename, seenIds)
                    : [],
            });
        });
    }
    else if (Array.isArray(paperData?.questions)) {
        sections.push({
            id: 'sec_1',
            title: paperData.topic || paperData.subject || 'General',
            questions: normalizeAndFilterQuestions(paperData.questions, filename, seenIds),
        });
    }
    const questionLookup = new Map();
    let totalMarks = 0;
    const sectionStats = new Map();
    sections.forEach((sec) => {
        const sStat = {
            sectionId: sec.id,
            sectionTitle: sec.title,
            total: sec.questions.length,
            attempted: 0,
            correct: 0,
            incorrect: 0,
            score: 0,
            maxScore: 0,
            timeTaken: 0,
        };
        sectionStats.set(sec.id, sStat);
        sec.questions.forEach((q, qIdx) => {
            const qId = String(q._id || q.question_id || q.id || `q_${sec.id}_${qIdx + 1}`);
            const opts = q?.options_english ||
                q?.en?.options ||
                q?.options ||
                q?.options_hindi ||
                q?.hn?.options ||
                [];
            const correctIndex = resolveCorrectAnswerIndex(q, opts.length);
            const correctOpt = opts[correctIndex];
            const correctText = typeof correctOpt === 'string'
                ? correctOpt
                : correctOpt?.value || correctOpt?.prompt || '';
            const pos = q.posMarks !== undefined && q.posMarks !== null && Number.isFinite(Number(q.posMarks))
                ? Number(q.posMarks)
                : q.marks?.positive !== undefined && Number.isFinite(Number(q.marks.positive))
                    ? Number(q.marks.positive)
                    : defaultPos;
            const neg = q.negMarks !== undefined && q.negMarks !== null && Number.isFinite(Number(q.negMarks))
                ? Number(q.negMarks)
                : q.marks?.negative !== undefined && Number.isFinite(Number(q.marks.negative))
                    ? Number(q.marks.negative)
                    : defaultNeg;
            totalMarks += pos;
            sStat.maxScore += pos;
            questionLookup.set(qId, {
                q,
                sectionId: sec.id,
                sectionTitle: sec.title,
                pos,
                neg,
                correctIndex,
                correctText,
                explanationEn: q?.ai_generated?.english?.explanation ||
                    q?.explanation_english ||
                    q?.explanation?.english ||
                    (typeof q?.explanation === 'string' ? q.explanation : '') ||
                    'No explanation available',
                explanationHi: q?.ai_generated?.hindi?.explanation ||
                    q?.explanation_hindi ||
                    q?.explanation?.hindi ||
                    '',
                keyConcepts: q?.ai_generated?.english?.key_concepts ||
                    q?.ai_generated?.hindi?.key_concepts ||
                    q?.key_concepts ||
                    [],
            });
        });
    });
    const submittedMap = new Map();
    for (const ans of answers || []) {
        if (!ans || typeof ans !== 'object' || typeof ans.questionId !== 'string' || !ans.questionId.trim()) {
            throw new GradingValidationError('Each answer must include a valid questionId string');
        }
        const qId = ans.questionId.trim();
        if (submittedMap.has(qId)) {
            throw new GradingValidationError(`Duplicate questionId submitted: ${qId}`);
        }
        const qMeta = questionLookup.get(qId);
        if (!qMeta) {
            throw new GradingValidationError(`Unknown questionId for this paper: ${qId}`);
        }
        if (ans.selectedOption !== null && ans.selectedOption !== undefined) {
            const optsCount = (qMeta.q?.options_english ||
                qMeta.q?.en?.options ||
                qMeta.q?.options ||
                qMeta.q?.options_hindi ||
                qMeta.q?.hn?.options ||
                []).length || 4;
            if (typeof ans.selectedOption !== 'number' ||
                !Number.isInteger(ans.selectedOption) ||
                ans.selectedOption < 0 ||
                ans.selectedOption >= optsCount) {
                throw new GradingValidationError(`Invalid selectedOption for ${qId}: must be null or integer 0..${optsCount - 1}`);
            }
        }
        submittedMap.set(qId, { ...ans, questionId: qId });
    }
    let overallScore = 0;
    let totalCorrect = 0;
    let totalIncorrect = 0;
    let totalAttempted = 0;
    const gradedAnswers = [];
    for (const [qId, meta] of questionLookup.entries()) {
        const sub = submittedMap.get(qId);
        const hasSelected = sub !== undefined &&
            sub.selectedOption !== null &&
            sub.selectedOption !== undefined &&
            Number.isFinite(Number(sub.selectedOption));
        let isCorrect = false;
        let marksAwarded = 0;
        const qTime = Number(sub?.timeTaken || 0);
        if (hasSelected) {
            totalAttempted++;
            isCorrect = Number(sub.selectedOption) === meta.correctIndex;
            marksAwarded = isCorrect ? meta.pos : -meta.neg;
            overallScore += marksAwarded;
            if (isCorrect)
                totalCorrect++;
            else
                totalIncorrect++;
            const sStat = sectionStats.get(meta.sectionId);
            if (sStat) {
                sStat.attempted++;
                if (isCorrect)
                    sStat.correct++;
                else
                    sStat.incorrect++;
                sStat.score += marksAwarded;
                sStat.timeTaken += qTime;
            }
        }
        gradedAnswers.push({
            questionId: qId,
            selectedOption: hasSelected ? Number(sub.selectedOption) : null,
            correctAnswerIndex: meta.correctIndex,
            correctAnswerText: meta.correctText,
            isCorrect,
            marksAwarded,
            timeTaken: qTime,
            explanation: {
                english: meta.explanationEn,
                hindi: meta.explanationHi,
            },
            keyConcepts: meta.keyConcepts,
        });
    }
    const totalQuestions = questionLookup.size;
    const totalUnattempted = Math.max(0, totalQuestions - totalAttempted);
    const accuracy = totalAttempted > 0 ? (totalCorrect / totalAttempted) * 100 : 0;
    const sectionAnalytics = Array.from(sectionStats.values()).map((s) => ({
        sectionId: s.sectionId,
        sectionTitle: s.sectionTitle,
        attempted: s.attempted,
        correct: s.correct,
        incorrect: s.incorrect,
        skipped: Math.max(0, s.total - s.attempted),
        accuracy: s.attempted > 0 ? (s.correct / s.attempted) * 100 : 0,
        score: Math.round(s.score * 100) / 100,
        maxScore: Math.round(s.maxScore * 100) / 100,
        timeTaken: s.timeTaken,
        averageTimePerQuestion: s.attempted > 0 ? s.timeTaken / s.attempted : 0,
    }));
    return {
        overallScore: Math.round(overallScore * 100) / 100,
        totalMarks: Math.round(totalMarks * 100) / 100,
        totalQuestions,
        totalAttempted,
        totalCorrect,
        totalIncorrect,
        totalUnattempted,
        accuracy: Math.round(accuracy * 100) / 100,
        timeTaken: timeTakenSeconds,
        sectionAnalytics,
        gradedAnswers,
    };
}
//# sourceMappingURL=paper-security.js.map