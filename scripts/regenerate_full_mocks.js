#!/usr/bin/env node
/**
 * Regenerates all 150 full_mocks/mock_test_*.json papers using all 167 topics
 * from tests_json/topic_wise/, prioritizing hard + medium + long analytical
 * questions and curating mock_test_1.json and mock_test_2.json as the flagship
 * 2 free sample papers.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TESTS_DIR = path.resolve(__dirname, '..', 'tests_json');
const TOPIC_DIR = path.join(TESTS_DIR, 'topic_wise');
const FULL_DIR = path.join(TESTS_DIR, 'full_mocks');

const QUESTIONS_PER_MOCK = 120;
const TOTAL_MOCKS = 150;

function extractTopicSlug(filename) {
  const m = filename.match(/^(.*?)_test_\d+\.json$/);
  return m ? m[1] : filename.replace(/\.json$/i, '');
}

function normalizeTextKey(q) {
  const txt = String(q.question_english || q.question || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return txt.slice(0, 180);
}

function isValidQuestion(q) {
  if (!q || typeof q !== 'object') return false;
  const stem = String(q.question_english || q.question_hindi || q.question || '').trim();
  if (stem.length < 15) return false;
  // Exclude orphan reading-comprehension questions that reference a missing external passage
  if (
    /(in the passage|of the passage|from the passage|to the passage|the excerpt|above excerpt|paragraph '[a-z0-9]+'|the above passage|given passage|according to the passage|following passage)/i.test(stem) &&
    stem.length < 550
  ) {
    return false;
  }
  const stemHi = String(q.question_hindi || '').trim();
  if (/(उपर्युक्त गद्यांश|गद्यांश के अनुसार|गद्यांश में)/.test(stemHi) && stemHi.length < 550) {
    return false;
  }
  const opts = Array.isArray(q.options_english) && q.options_english.length >= 2
    ? q.options_english
    : Array.isArray(q.options_hindi) && q.options_hindi.length >= 2
    ? q.options_hindi
    : Array.isArray(q.options) && q.options.length >= 2
    ? q.options
    : null;
  if (!opts) return false;
  if (q.correct_answer === undefined || q.correct_answer === null || q.correct_answer === '') return false;
  return true;
}

function isLongestCorrect(q) {
  const opts = Array.isArray(q.options_english) ? q.options_english : [];
  const ans = String(q.correct_answer || '').trim().toLowerCase();
  if (opts.length !== 4 || !['a', 'b', 'c', 'd'].includes(ans)) return false;
  const idx = ans.charCodeAt(0) - 97;
  const lens = opts.map((o) => String(o || '').trim().length);
  const maxL = Math.max(...lens);
  return lens[idx] === maxL && lens.filter((l) => l === maxL).length === 1;
}

function optionBalanceScore(q) {
  const opts = Array.isArray(q.options_english) ? q.options_english : [];
  if (opts.length !== 4) return 0;
  const lens = opts.map((o) => String(o || '').trim().length);
  const maxL = Math.max(...lens);
  const minL = Math.min(...lens);
  if (minL === 0) return -300;
  const ratio = maxL / minL;
  let s = 0;
  if (maxL <= 95) s += 160;
  else if (maxL <= 130) s += 70;
  else s -= Math.min(220, maxL - 130);
  if (ratio <= 1.45) s += 140;
  else if (ratio <= 1.85) s += 50;
  else s -= Math.round((ratio - 1.85) * 110);
  if (isLongestCorrect(q)) s -= 240;
  return s;
}

function scoreQuestionQuality(q) {
  const diff = String(q.difficulty || 'medium').toLowerCase();
  let score = 0;
  if (diff === 'hard') score += 500;
  else if (diff === 'medium') score += 250;
  else score += 20; // easy

  const len = String(q.question_english || '').trim().length;
  // Reward longer, analytical / scenario / multi-statement questions (capped)
  score += Math.min(350, len);

  const explEn = String(q.explanation_english || '').trim();
  const explHi = String(q.explanation_hindi || '').trim();
  if (explEn.length > 40) score += 80;
  if (explHi.length > 40) score += 40;
  if (String(q.question_hindi || '').trim().length > 15) score += 30;
  if (Array.isArray(q.options_hindi) && q.options_hindi.length >= 4) score += 20;
  score += optionBalanceScore(q);
  return score;
}

function main() {
  const topicFiles = fs.readdirSync(TOPIC_DIR).filter((f) => f.endsWith('.json')).sort();
  const bySlug = new Map();
  const globalDedup = new Map(); // textKey -> { slug, q, quality }

  for (const file of topicFiles) {
    const slug = extractTopicSlug(file);
    let data;
    try {
      data = JSON.parse(fs.readFileSync(path.join(TOPIC_DIR, file), 'utf8'));
    } catch {
      continue;
    }
    const qs = Array.isArray(data.questions) ? data.questions : [];
    for (const q of qs) {
      if (!isValidQuestion(q)) continue;
      const key = normalizeTextKey(q);
      if (!key) continue;
      const quality = scoreQuestionQuality(q);
      const existing = globalDedup.get(key);
      if (!existing || quality > existing.quality) {
        globalDedup.set(key, { slug, q: { ...q, topic: q.topic || slug.replace(/[_-]+/g, ' ') }, quality });
      }
    }
  }

  for (const { slug, q, quality } of globalDedup.values()) {
    if (!bySlug.has(slug)) bySlug.set(slug, []);
    bySlug.get(slug).push({ q, quality });
  }

  const allSlugs = Array.from(bySlug.keys()).sort();
  for (const slug of allSlugs) {
    bySlug.get(slug).sort((a, b) => b.quality - a.quality);
  }

  console.log(`Loaded ${globalDedup.size} unique valid questions across ${allSlugs.length} topic slugs.`);

  // Preserve existing test_ids so bookmarks/history remain valid
  const existingMeta = new Map();
  for (let i = 1; i <= TOTAL_MOCKS; i++) {
    const fn = `mock_test_${i}.json`;
    const fp = path.join(FULL_DIR, fn);
    if (fs.existsSync(fp)) {
      try {
        const old = JSON.parse(fs.readFileSync(fp, 'utf8'));
        existingMeta.set(i, {
          test_id: old.test_id || crypto.randomUUID(),
          created_at: old.created_at || new Date().toISOString(),
        });
      } catch {}
    }
  }

  // Track cursor per slug; reset cursor cleanly when a slug wraps around
  const cursors = new Map(allSlugs.map((s) => [s, 0]));

  // Order slugs so sample tests get maximum diversity across pedagogy, admin, laws, GK, IT, language
  // and rotate starting offset for each mock test
  for (let mockNum = 1; mockNum <= TOTAL_MOCKS; mockNum++) {
    const isSample = mockNum <= 2;
    const selected = [];
    const usedIdsInMock = new Set();
    const usedTextsInMock = new Set();

    // Rotate starting slug each mock so all 167 topics appear evenly across mocks
    const startOffset = ((mockNum - 1) * 17) % allSlugs.length;

    // Pass 1: pick 1 question per distinct slug (up to QUESTIONS_PER_MOCK = 120 distinct topics per test!)
    // Pass 2+: if needed, pick more
    let pass = 0;
    while (selected.length < QUESTIONS_PER_MOCK && pass < 5) {
      for (let i = 0; i < allSlugs.length && selected.length < QUESTIONS_PER_MOCK; i++) {
        const slug = allSlugs[(startOffset + i) % allSlugs.length];
        const pool = bySlug.get(slug);
        if (!pool || pool.length === 0) continue;

        let idx = cursors.get(slug) || 0;
        let picked = null;
        let attempts = 0;

        while (attempts < pool.length) {
          const candidate = pool[idx % pool.length];
          idx = (idx + 1) % pool.length;
          attempts++;

          const diff = String(candidate.q.difficulty || 'medium').toLowerCase();
          if (isSample && diff === 'easy') {
            continue;
          }

          const tKey = normalizeTextKey(candidate.q);
          if (usedTextsInMock.has(tKey)) continue;

          picked = candidate.q;
          break;
        }

        cursors.set(slug, idx);

        if (picked) {
          usedTextsInMock.add(normalizeTextKey(picked));
          let qId = String(picked.id || `m${mockNum}_q${selected.length + 1}`);
          if (usedIdsInMock.has(qId)) {
            qId = `${qId}_m${mockNum}_${selected.length + 1}`;
          }
          usedIdsInMock.add(qId);
          selected.push({ ...picked, id: qId });
        }
      }
      pass++;
    }

    const meta = existingMeta.get(mockNum) || {
      test_id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };

    const payload = {
      test_id: meta.test_id,
      test_name: `UPSC Principal Mock Test ${mockNum}`,
      type: 'full_mock',
      created_at: meta.created_at,
      regenerated_at: new Date().toISOString(),
      questions: selected,
    };

    const outPath = path.join(FULL_DIR, `mock_test_${mockNum}.json`);
    fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');

    if (mockNum <= 3 || mockNum === TOTAL_MOCKS) {
      const diffs = selected.reduce((acc, q) => {
        const d = String(q.difficulty || 'unknown').toLowerCase();
        acc[d] = (acc[d] || 0) + 1;
        return acc;
      }, {});
      const avgLen = Math.round(
        selected.reduce((s, q) => s + String(q.question_english || '').length, 0) / selected.length
      );
      const uniqueTopics = new Set(selected.map((q) => q.topic)).size;
      console.log(
        `mock_test_${mockNum}.json: ${selected.length} Qs, ${uniqueTopics} unique topics, avgLen=${avgLen} chars, diffs=${JSON.stringify(diffs)}`
      );
    }
  }

  console.log(`✅ Regenerated all ${TOTAL_MOCKS} full_mocks successfully.`);
}

main();
