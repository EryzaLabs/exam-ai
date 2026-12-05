import { ContentAsset } from './content-store';
export interface YouTubeConnectionStatus {
    connected: boolean;
    reason?: string;
}
export declare function getYouTubeConnectionStatus(): YouTubeConnectionStatus;
export declare function publishYouTubeShort(asset: ContentAsset, videoFilePath: string): Promise<{
    success: boolean;
    videoId?: string;
    error?: string;
}>;
//# sourceMappingURL=youtube-publisher.d.ts.map