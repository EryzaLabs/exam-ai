"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildSrtCaptions = buildSrtCaptions;
exports.renderShortVideo = renderShortVideo;
const child_process_1 = require("child_process");
const util_1 = require("util");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const execFileAsync = (0, util_1.promisify)(child_process_1.execFile);
function formatSrtTime(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.round((sec - Math.floor(sec)) * 1000);
    const pad = (n, w = 2) => String(n).padStart(w, '0');
    return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}
function buildSrtCaptions(params) {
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
function wrapText(text, maxChars = 38) {
    const words = text.replace(/\s+/g, ' ').trim().split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
        if ((cur + ' ' + w).trim().length > maxChars) {
            if (cur)
                lines.push(cur);
            cur = w;
        }
        else {
            cur = (cur + ' ' + w).trim();
        }
    }
    if (cur)
        lines.push(cur);
    return lines.slice(0, 8).join('\n');
}
/**
 * Renders a branded 1080x1920 vertical YouTube Short MP4 using free local tools:
 * - espeak-ng for voiceover WAV
 * - ffmpeg for Chalkboard-themed video + captions overlay
 */
async function renderShortVideo(asset, outputDir) {
    if (!asset.script) {
        throw new Error(`Asset ${asset.contentId} has no video script`);
    }
    fs_1.default.mkdirSync(outputDir, { recursive: true });
    const srtPath = path_1.default.join(outputDir, `${asset.contentId}.srt`);
    const wavPath = path_1.default.join(outputDir, `${asset.contentId}.wav`);
    const videoPath = path_1.default.join(outputDir, `${asset.contentId}.mp4`);
    const textPath = path_1.default.join(outputDir, `${asset.contentId}_slide.txt`);
    fs_1.default.writeFileSync(srtPath, asset.script.captionsSrt, 'utf8');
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
    fs_1.default.writeFileSync(textPath, slideContent, 'utf8');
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
    if (fs_1.default.existsSync(wavPath))
        fs_1.default.unlinkSync(wavPath);
    if (fs_1.default.existsSync(textPath))
        fs_1.default.unlinkSync(textPath);
    return { videoPath, srtPath, durationSec: dur };
}
//# sourceMappingURL=video-producer.js.map