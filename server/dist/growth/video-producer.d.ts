import { ContentAsset } from './content-store';
export declare function buildSrtCaptions(params: {
    hook: string;
    question: string;
    answerText: string;
    explanation: string;
    cta: string;
    durationSec: number;
}): string;
/**
 * Renders a branded 1080x1920 vertical YouTube Short MP4 using free local tools:
 * - espeak-ng for voiceover WAV
 * - ffmpeg for Chalkboard-themed video + captions overlay
 */
export declare function renderShortVideo(asset: ContentAsset, outputDir: string): Promise<{
    videoPath: string;
    srtPath: string;
    durationSec: number;
}>;
//# sourceMappingURL=video-producer.d.ts.map