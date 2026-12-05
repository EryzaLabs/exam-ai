import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';
import { ContentAsset } from './content-store';

const execFileAsync = promisify(execFile);

function formatSrtTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.round((sec - Math.floor(sec)) * 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

export function buildSrtCaptions(params: {
  hook: string;
  question: string;
  answerText: string;
  explanation: string;
  cta: string;
  durationSec: number;
}): string {
  const { hook, question, answerText, explanation, cta, durationSec } = params;
  const t1 = 3;
  const t2 = Math.round(durationSec * 0.45);
  const t3 = Math.round(durationSec * 0.78);
  const shortExpl = explanation.length > 160 ? `${explanation.slice(0, 157)}...` : explanation;

  return [
    `1\n${formatSrtTime(0)} --> ${formatSrtTime(t1)}\n${hook}`,
    `2\n${formatSrtTime(t1)} --> ${formatSrtTime(t2)}\n${question}`,
    `3\n${formatSrtTime(t2)} --> ${formatSrtTime(t3)}\nAnswer: ${answerText}\n${shortExpl}`,
    `4\n${formatSrtTime(t3)} --> ${formatSrtTime(durationSec)}\n${cta}`,
  ].join('\n\n');
}

function wrapText(text: string, maxChars = 38): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars) {
      if (cur) lines.push(cur);
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 8).join('\n');
}

/**
 * Renders a branded 1080x1920 vertical YouTube Short MP4 using free local tools:
 * - espeak-ng for voiceover WAV
 * - ffmpeg for Chalkboard-themed video + captions overlay
 */
export async function renderShortVideo(
  asset: ContentAsset,
  outputDir: string
): Promise<{ videoPath: string; srtPath: string; durationSec: number }> {
  if (!asset.script) {
    throw new Error(`Asset ${asset.contentId} has no video script`);
  }
  fs.mkdirSync(outputDir, { recursive: true });

  const srtPath = path.join(outputDir, `${asset.contentId}.srt`);
  const wavPath = path.join(outputDir, `${asset.contentId}.wav`);
  const videoPath = path.join(outputDir, `${asset.contentId}.mp4`);
  const textPath = path.join(outputDir, `${asset.contentId}_slide.txt`);

  fs.writeFileSync(srtPath, asset.script.captionsSrt, 'utf8');

  const spokenText = `${asset.script.hook}. ${asset.script.question}. Correct answer is ${asset.script.answerText}. ${asset.script.explanation.slice(0, 180)}. ${asset.script.cta}`;
  await execFileAsync('espeak-ng', ['-s', '155', '-w', wavPath, spokenText]);

  const slideContent = [
    `ASTRA EXAM AI • ${asset.exam.toUpperCase()}`,
    '',
    wrapText(asset.script.question, 36),
    '',
    ...asset.script.options.slice(0, 4).map((o, idx) => `${String.fromCharCode(65 + idx)}) ${o.slice(0, 42)}`),
    '',
    `ANS: ${asset.script.answerText.slice(0, 44)}`,
    '',
    '2 FULL TESTS FREE — NO SIGN-UP REQUIRED',
  ].join('\n');
  fs.writeFileSync(textPath, slideContent, 'utf8');

  const dur = asset.script.durationSec || 25;
  await execFileAsync('ffmpeg', [
    '-y',
    '-f', 'lavfi',
    '-i', `color=c=#101C18:s=1080x1920:d=${dur}`,
    '-i', wavPath,
    '-vf', `drawtext=textfile=${textPath}:fontcolor=#F8FAFC:fontsize=40:line_spacing=16:x=(w-text_w)/2:y=(h-text_h)/2`,
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-shortest',
    videoPath,
  ]);

  if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath);
  if (fs.existsSync(textPath)) fs.unlinkSync(textPath);

  return { videoPath, srtPath, durationSec: dur };
}
