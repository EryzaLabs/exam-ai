/**
 * Topic & paper filtering for UP Principal / UP Headmaster (UPESSC / UPPSC) mode.
 * Excludes Delhi-specific legislation, Central Govt service rules, advanced pedagogy,
 * and other topics outside the UPESSC syllabus while keeping them intact for UPSC Principal.
 */

const UP_EXCLUDED_TOPIC_EXACT = new Set([
  // Delhi-specific legislation & administration
  'dea 1973',
  'delhi education act 1973 and delhi school education rules 1973',
  'delhi government school admission guidelines',
  'doe',
  'doe directorate of education delhi circulars and guidelines',
  'admission guidelines',

  // Central government service rules
  'ccs (cca) rules, 1965: disciplinary procedures',
  'ccs (conduct) rules, 1964: civil services code',
  'ccs pension rules 2021 and nps',
  'fr sr',
  'fundamental and supplementary rules fr and sr',
  'ltc rules',
  'leave and leave travel concession ltc rules',
  'medical attendance rules',
  'medical attendance rules cghs',
  'pay rules',
  'contract labour abolition and regulation act 1970',
  'labour abolition',
  'national pension system (nps) & retirement rules',

  // Advanced pedagogy
  'assessment for learning v2',
  'educational measurement concepts tools and techniques',
  'statistics in education',
  'types of tests',
  'grading systems and reporting',
  'scope of pedagogy',
  'learning theories',
  'motivation and classroom psychology',
  'formative and summative evaluation cce',

  // Other less relevant topics
  'world geography and international landmarks',
  'banking finance and fiscal policy',
  'sustainable development goals and global development agenda',
  'government e procurement grievance and administrative portals',
  'digital payments and financial technology',
  'cybersecurity and data protection',
  'internet and networking basics',
]);

export function extractTopicNameFromTitle(title: string): string {
  const raw = (title || '').trim();
  const parts = raw.split(/\s*[•\-–]\s*Practice\s*Set\s*\d+.*$/i);
  let name = parts[0]?.trim() || raw;
  if (!name || name === raw) {
    name = raw.replace(/[_\s]*test[_\s]*\d+.*$/i, '').trim();
  }
  return name || 'General Topics';
}

export function isTopicAllowedForExam(topicOrTitle: string, examMode: string): boolean {
  if (examMode !== 'uppsc') return true;
  const normalized = extractTopicNameFromTitle(topicOrTitle).toLowerCase().trim();
  return !UP_EXCLUDED_TOPIC_EXACT.has(normalized);
}
