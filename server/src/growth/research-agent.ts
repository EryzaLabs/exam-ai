import fs from 'fs';
import path from 'path';
import { ExamCategory } from './content-store';

export interface VerifiedQuestionSample {
  exam: ExamCategory;
  topic: string;
  paperFilename: string;
  questionId: string;
  questionEn: string;
  questionHi: string;
  optionsEn: string[];
  correctIndex: number;
  answerText: string;
  explanationEn: string;
  explanationHi: string;
}

const DATA_ROOT =
  [
    path.resolve(process.cwd(), '..'),
    process.cwd(),
    path.resolve(__dirname, '../../../'),
    path.resolve(__dirname, '../../../../'),
  ].find((p) => fs.existsSync(path.join(p, 'tests_json'))) ||
  path.resolve(__dirname, '../../../');

const TESTS_DIR = path.join(DATA_ROOT, 'tests_json');

function loadQuarantinedIds(): Set<string> {
  const set = new Set<string>();
  try {
    const qPath = path.resolve(process.cwd(), 'data/quarantined_questions.json');
    if (fs.existsSync(qPath)) {
      const parsed = JSON.parse(fs.readFileSync(qPath, 'utf8'));
      for (const item of parsed.items || []) {
        if (item?.paper && item?.id) set.add(`${item.paper}::${item.id}`);
      }
    }
  } catch {}
  return set;
}

function resolveAnsIdx(raw: any, count: number): number {
  if (typeof raw === 'number' && Number.isInteger(raw)) {
    return raw >= 1 && raw <= count ? raw - 1 : Math.max(0, Math.min(count - 1, raw));
  }
  const s = String(raw || '').trim().toLowerCase();
  const map: Record<string, number> = { a: 0, b: 1, c: 2, d: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
  if (s in map) return map[s];
  return 0;
}

function extractOptionStrings(opts: any[]): string[] {
  return (opts || [])
    .map((o) => (typeof o === 'string' ? o : o?.value || o?.prompt || ''))
    .map((s) => String(s).replace(/<[^>]*>/g, '').trim())
    .filter(Boolean);
}

/**
 * Extracts verified, non-quarantined questions from tests_json/ across
 * UPSC Principal, UP Principal, DSSSB TGT, and DSSSB PGT.
 */
export function sampleVerifiedQuestions(limitPerExam = 25): Record<ExamCategory, VerifiedQuestionSample[]> {
  const quarantined = loadQuarantinedIds();
  const buckets: Record<ExamCategory, VerifiedQuestionSample[]> = {
    upsc: [],
    uppsc: [],
    tgt: [],
    pgt: [],
  };

  const scanFolder = (
    folder: 'topic_wise' | 'full_mocks' | 'tgt_pgt',
    targetExamResolver: (filename: string) => ExamCategory
  ) => {
    const dir = path.join(TESTS_DIR, folder);
    if (!fs.existsSync(dir)) return;
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
    for (const f of files) {
      const paperFilename = `${folder}/${f}`;
      const exam = targetExamResolver(f);
      if (buckets[exam].length >= limitPerExam) continue;

      try {
        const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        const qs = Array.isArray(data.questions)
          ? data.questions
          : Array.isArray(data.sections)
          ? data.sections.flatMap((s: any) => s.questions || [])
          : [];

        for (let i = 0; i < qs.length; i++) {
          if (buckets[exam].length >= limitPerExam) break;
          const q = qs[i];
          const qId = String(q._id || q.question_id || q.id || `q_${i + 1}`);
          if (quarantined.has(`${paperFilename}::${qId}`)) continue;

          const qEn = String(q.question_english || q.en?.value || q.question || '')
            .replace(/<[^>]*>/g, '')
            .trim();
          const qHi = String(q.question_hindi || q.hn?.value || '')
            .replace(/<[^>]*>/g, '')
            .trim();
          if (!qEn || qEn.length > 260) continue; // Keep concise for Shorts & Telegram

          const optsEn = extractOptionStrings(q.options_english || q.en?.options || q.options || []);
          if (optsEn.length < 4) continue;

          const rawAns =
            q.correct_answer ??
            q.ai_generated?.english?.correct_answer ??
            q.correctOption;
          if (rawAns === undefined || rawAns === null || String(rawAns).trim() === '') continue;

          const correctIndex = resolveAnsIdx(rawAns, optsEn.length);
          const explEn = String(
            q.explanation_english || q.ai_generated?.english?.explanation || q.explanation || ''
          )
            .replace(/<[^>]*>/g, '')
            .trim();
          const explHi = String(
            q.explanation_hindi || q.ai_generated?.hindi?.explanation || ''
          )
            .replace(/<[^>]*>/g, '')
            .trim();
          if (!explEn || explEn.length < 15) continue;

          const topic = String(
            q.topic || data.topic || data.subject || f.replace(/_test_\d+\.json$/, '').replace(/[_-]+/g, ' ')
          ).trim();

          buckets[exam].push({
            exam,
            topic,
            paperFilename,
            questionId: qId,
            questionEn: qEn,
            questionHi: qHi,
            optionsEn: optsEn.slice(0, 4),
            correctIndex,
            answerText: optsEn[correctIndex] || optsEn[0],
            explanationEn: explEn,
            explanationHi: explHi,
          });
          break; // 1 diverse question per file first
        }
      } catch {}
    }
  };

  // Topic-wise & full mocks feed UPSC Principal and UP Principal
  let toggle = 0;
  scanFolder('topic_wise', () => (toggle++ % 2 === 0 ? 'upsc' : 'uppsc'));
  scanFolder('full_mocks', () => (toggle++ % 2 === 0 ? 'upsc' : 'uppsc'));
  scanFolder('tgt_pgt', (f) => (f.includes('pgt_') ? 'pgt' : 'tgt'));

  return buckets;
}

export const EXAM_PLAYLIST_MAP: Record<ExamCategory, string> = {
  upsc: 'UPSC Principal Daily Practice & CCS/GFR Shorts',
  uppsc: 'UP Principal (UPPSC) Education Policy & Admin Shorts',
  tgt: 'DSSSB TGT Previous Year & Pedagogy Shorts',
  pgt: 'DSSSB PGT Subject-Wise Revision Shorts',
};
