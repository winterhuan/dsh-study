import type { LessonAudio } from '../knowledge/audio-schema.ts';
import type { Translate } from './knowledge/copy.ts';
export interface EnglishPlaylistProps {
    recordings: LessonAudio[];
    loadAudio(recording: LessonAudio, signal: AbortSignal): Promise<{
        mediaType: string;
        data: string;
    }>;
    t: Translate;
    titleKey?: 'playlistTitle' | 'chinesePlaylistTitle';
    disclaimerKey?: 'playlistDisclaimer' | 'chinesePlaylistDisclaimer';
    storageKey?: string;
    groupLabelOf?(recording: LessonAudio): string | undefined;
    canJumpListening?(recording: LessonAudio): boolean;
    onJumpListening?(recording: LessonAudio): void;
}
/** Sequential/looping textbook audio player; casual listening stays separate from learning evidence. */
export declare function EnglishPlaylist({ recordings, loadAudio, t, titleKey, disclaimerKey, storageKey, groupLabelOf, canJumpListening, onJumpListening }: EnglishPlaylistProps): import("react").JSX.Element;
//# sourceMappingURL=english-playlist.d.ts.map