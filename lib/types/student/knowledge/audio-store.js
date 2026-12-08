import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, writeFileSync, linkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { parseBuffer } from 'music-metadata';
import { materialBytes } from "../records/textbooks.js";
import { textbookId, TextbookError } from "../textbooks/schema.js";
import { MAX_AUDIO_BYTES, lessonAudioSchema } from "./audio-schema.js";
const hash = (value) => createHash('sha256').update(value).digest('hex');
/** One connection owns associations; source files remain available to admitted courses after removal. */
export class LessonAudioStore {
    db;
    workspace;
    constructor(db, workspace) {
        this.db = db;
        this.workspace = workspace;
        db.exec('CREATE TABLE IF NOT EXISTS textbook_audio (id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(book_id), body TEXT NOT NULL CHECK(json_valid(body))) STRICT');
    }
    /** List metadata without reading or transferring recordings. */
    list(bookId) {
        return this.db.prepare('SELECT body FROM textbook_audio WHERE book_id=? ORDER BY rowid').all(textbookId.parse(bookId)).map(row => lessonAudioSchema.parse(JSON.parse(String(row.body))));
    }
    /** Import a decodable audio container; repeated originals in the same lesson reuse their identity. */
    async upload(input, lesson, signal) {
        const bytes = Buffer.from(input.data, 'base64');
        if (!bytes.length || bytes.length > MAX_AUDIO_BYTES || bytes.toString('base64') !== input.data)
            throw new TextbookError('invalid', '音频文件无效或超过 20 MB');
        const extension = input.filename.split('.').at(-1)?.toLowerCase();
        const mediaType = extension === 'm4a' ? 'audio/mp4' : extension === 'mp3' ? 'audio/mpeg' : extension === 'wav' ? 'audio/wav' : undefined;
        if (!mediaType)
            throw new TextbookError('invalid', '请选择 M4A、MP3 或 WAV 音频');
        const metadata = await parseBuffer(bytes, { mimeType: mediaType, size: bytes.length }, { duration: true, skipCovers: true }).catch(() => { throw new TextbookError('invalid', '无法读取音频，请检查文件是否完整'); });
        const duration = metadata.format.duration;
        signal.throwIfAborted();
        const container = metadata.format.container ?? '';
        if (!duration || !Number.isFinite(duration) || duration > 7200 || metadata.format.hasVideo || !metadata.format.numberOfChannels || !(extension === 'm4a' ? /M4A|isom|mp4/iu.test(container) : extension === 'wav' ? /WAVE/iu.test(container) : /MPEG/iu.test(container)))
            throw new TextbookError('invalid', '请选择完整且不超过两小时的音频文件');
        const digest = hash(bytes), id = hash(JSON.stringify([input.bookId, lesson.id, lesson.pageIds, digest]));
        const prior = this.list(input.bookId).find(item => item.id === id);
        if (prior) {
            this.bytes(prior);
            return prior;
        }
        if (this.list(input.bookId).length >= 100)
            throw new TextbookError('invalid', '每本课本最多保存 100 份示范音频');
        const path = `.study/textbooks/${textbookId.parse(input.bookId)}/audio/${digest}.${extension}`;
        let directory = this.workspace;
        for (const segment of path.split('/').slice(0, -1)) {
            directory = join(directory, segment);
            try {
                mkdirSync(directory);
            }
            catch (error) {
                if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST'))
                    throw error;
            }
            const stat = lstatSync(directory);
            if (!stat.isDirectory() || stat.isSymbolicLink())
                throw new TextbookError('invalid', '音频目录必须位于当前学习工作区');
        }
        const temporary = join(directory, randomUUID() + '.tmp');
        writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 });
        try {
            try {
                linkSync(temporary, join(this.workspace, path));
            }
            catch (error) {
                if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST'))
                    throw error;
            }
        }
        finally {
            unlinkSync(temporary);
        }
        const recording = lessonAudioSchema.parse({ id, bookId: input.bookId, lessonId: lesson.id, pageIds: lesson.pageIds, title: input.title, description: input.description, filename: input.filename, path, sha256: digest, mediaType, byteLength: bytes.length, duration, createdAt: Date.now() });
        this.bytes(recording);
        this.db.prepare('INSERT OR IGNORE INTO textbook_audio VALUES(?,?,?)').run(id, input.bookId, JSON.stringify(recording));
        return this.list(input.bookId).find(item => item.id === id);
    }
    /** Remove a library association; courses retain their original source reference. */
    remove(bookId, id) {
        this.db.prepare('DELETE FROM textbook_audio WHERE book_id=? AND id=?').run(textbookId.parse(bookId), textbookId.parse(id));
    }
    /** Read the exact retained original and reject file replacement or path escape. */
    bytes(recording) {
        if (!recording.path.startsWith(`.study/textbooks/${textbookId.parse(recording.bookId)}/audio/${recording.sha256}.`))
            throw new TextbookError('invalid', '音频来源与课本不一致');
        const bytes = materialBytes(this.workspace, recording.path);
        if (bytes.length !== recording.byteLength || hash(bytes) !== recording.sha256)
            throw new TextbookError('conflict', '音频原文件已改变，请重新导入');
        return bytes;
    }
}
//# sourceMappingURL=audio-store.js.map