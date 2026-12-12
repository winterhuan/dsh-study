import type { LessonAudio } from '../knowledge/audio-schema.ts';
import type { Translate } from './knowledge/copy.ts';
export interface EnglishPlaylistProps {
    recordings: LessonAudio[];
    loadAudio(recording: LessonAudio, signal: AbortSignal): Promise<{
        mediaType: string;
        data: string;
    }>;
    t: Translate;
}
export declare function EnglishPlaylist({ recordings, loadAudio, t }: EnglishPlaylistProps): import("react").JSX.Element;
//# sourceMappingURL=english-playlist.d.ts.map