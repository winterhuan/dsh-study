import { readFileAsBase64 } from "./client-utils.js";
const mediaTypes = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg'];
const maxBytes = 6 * 1024 * 1024;
/** Encode one bounded learner recording for native answer admission. */
export async function readRecording(blob) {
    const mediaType = mediaTypes.find(type => blob.type.split(';')[0] === type);
    if (!mediaType || !blob.size || blob.size > maxBytes)
        throw new Error('recording');
    return { mediaType, data: await readFileAsBase64(blob) };
}
//# sourceMappingURL=recording.js.map