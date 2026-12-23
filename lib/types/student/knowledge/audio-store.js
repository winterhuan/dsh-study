import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, writeFile, link, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { parseBuffer } from 'music-metadata';
import { materialBytes, materialBytesAsync } from "../records/textbooks.js";
import { textbookId, TextbookError } from "../textbooks/schema.js";
import { MAX_AUDIO_BYTES, lessonAudioSchema } from "./audio-schema.js";
import { canonical } from "../learning/shared.js";
import { transcriptSchema } from "./transcript.js";
const hash = (value) => createHash('sha256').update(value).digest('hex');
/** One connection owns associations; source files remain available to admitted courses after removal. */
export class LessonAudioStore {
    db;
    workspace;
    constructor(db, workspace) {
        this.db = db;
        this.workspace = workspace;
        db.exec('CREATE TABLE IF NOT EXISTS textbook_audio (id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(book_id), body TEXT NOT NULL CHECK(json_valid(body))) STRICT; CREATE INDEX IF NOT EXISTS textbook_audio_book ON textbook_audio(book_id);');
        db.exec(`CREATE TABLE IF NOT EXISTS learning_transcripts (audio TEXT NOT NULL, revision INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(audio,revision)) STRICT;
      CREATE TABLE IF NOT EXISTS learning_receipts (id TEXT PRIMARY KEY, hash TEXT NOT NULL, result TEXT NOT NULL) STRICT;`);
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
                await mkdir(directory);
            }
            catch (error) {
                if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST'))
                    throw error;
            }
            const stat = await lstat(directory);
            if (!stat.isDirectory() || stat.isSymbolicLink())
                throw new TextbookError('invalid', '音频目录必须位于当前学习工作区');
        }
        const temporary = join(directory, randomUUID() + '.tmp');
        await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
        try {
            try {
                await link(temporary, join(this.workspace, path));
            }
            catch (error) {
                if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST'))
                    throw error;
            }
        }
        finally {
            await unlink(temporary).catch(() => undefined);
        }
        const recording = lessonAudioSchema.parse({ id, bookId: input.bookId, lessonId: lesson.id, pageIds: lesson.pageIds, title: input.title, description: input.description, filename: input.filename, path, sha256: digest, mediaType, byteLength: bytes.length, duration, createdAt: Date.now() });
        await this.bytesAsync(recording);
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
    /** Asynchronously read the exact retained original without blocking the event loop. */
    async bytesAsync(recording) {
        if (!recording.path.startsWith(`.study/textbooks/${textbookId.parse(recording.bookId)}/audio/${recording.sha256}.`))
            throw new TextbookError('invalid', '音频来源与课本不一致');
        const bytes = await materialBytesAsync(this.workspace, recording.path);
        if (bytes.length !== recording.byteLength || hash(bytes) !== recording.sha256)
            throw new TextbookError('conflict', '音频原文件已改变，请重新导入');
        return bytes;
    }
    /** Read the latest transcript for this recording, marking a replaced source stale. */
    transcript(audioId, sha256) {
        const row = this.db.prepare('SELECT body FROM learning_transcripts WHERE audio=? ORDER BY revision DESC LIMIT 1').get(audioId);
        if (!row)
            return;
        const value = transcriptSchema.parse(JSON.parse(String(row.body)));
        return value.sha256 === sha256 ? value : { ...value, state: 'stale' };
    }
    /** Summarize transcript readiness for catalog rendering without transferring transcript text. */
    transcriptSummary(audioId, sha256) {
        const row = this.db.prepare('SELECT body FROM learning_transcripts WHERE audio=? ORDER BY revision DESC LIMIT 1').get(audioId);
        if (!row)
            return { state: 'none', revision: 0, segments: 0 };
        const value = transcriptSchema.parse(JSON.parse(String(row.body)));
        return { state: value.sha256 === sha256 ? value.state : 'stale', revision: value.revision, segments: value.segments.length };
    }
    /** Return a completed request before spending another model call. */
    transcriptReceipt(command) {
        const row = this.db.prepare('SELECT hash, result FROM learning_receipts WHERE id=?').get(hash(canonical(['transcript', command.audioId, command.requestId])));
        if (!row)
            return;
        if (row.hash !== hash(canonical(command)))
            throw new Error('同一次操作的内容已改变，请重新打开后重试');
        return transcriptSchema.parse(JSON.parse(String(row.result)));
    }
    /** Write a new transcript revision and its retry receipt together. */
    saveTranscript(command, duration, generated) {
        const id = hash(canonical(['transcript', command.audioId, command.requestId]));
        const digest = hash(canonical(command));
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const prior = this.db.prepare('SELECT hash, result FROM learning_receipts WHERE id=?').get(id);
            if (prior && prior.hash !== digest)
                throw new Error('同一次操作的内容已改变，请刷新后重试');
            const value = prior
                ? transcriptSchema.parse(JSON.parse(String(prior.result)))
                : this.writeTranscript(command, duration, generated);
            if (!prior)
                this.db.prepare('INSERT INTO learning_receipts VALUES(?,?,?)').run(id, digest, JSON.stringify(value));
            this.db.exec('COMMIT');
            return value;
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }
    writeTranscript(command, duration, generated) {
        const current = this.transcript(command.audioId, command.sha256);
        if ((current?.revision ?? 0) !== command.revision)
            throw new Error('转写已更新，请重新打开后核对');
        if (command.action === 'review' && current?.state !== 'draft')
            throw new Error('请先保存转写草稿，再对照音频核对');
        const transcript = transcriptSchema.parse({
            audioId: command.audioId, sha256: command.sha256, duration, revision: command.revision + 1,
            state: command.action === 'review' ? 'reviewed' : 'draft',
            segments: command.action === 'generate' ? generated : command.action === 'save' ? command.segments : current.segments,
            reviewedAt: command.action === 'review' ? Date.now() : null,
        });
        this.db.prepare('INSERT INTO learning_transcripts VALUES(?,?,?)').run(transcript.audioId, transcript.revision, JSON.stringify(transcript));
        return transcript;
    }
}
//# sourceMappingURL=audio-store.js.map