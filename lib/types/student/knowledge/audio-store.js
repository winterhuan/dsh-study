import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, writeFile, link, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { parseBuffer } from 'music-metadata';
import { materialBytes, materialBytesAsync } from "../records/textbooks.js";
import { textbookId, TextbookError } from "../textbooks/schema.js";
import { MAX_AUDIO_BYTES, lessonAudioSchema } from "./audio-schema.js";
import { canonical } from "../learning/shared.js";
import { migrateTables, runImmediateTransaction } from "../shared-io.js";
import { transcriptSchema } from "./transcript.js";
import { audioColumns, ensureAudioTables, latestTranscriptRevision, lessonAudioFromRow, readTranscriptRows, registerFileMetadata, saveTranscriptRows } from "./audio-tables.js";
const hash = (value) => createHash('sha256').update(value).digest('hex');
/** One connection owns associations; source files remain available to admitted courses after removal. */
export class LessonAudioStore {
    db;
    workspace;
    constructor(db, workspace) {
        this.db = db;
        this.workspace = workspace;
        ensureAudioTables(db);
    }
    /** List metadata without reading or transferring recordings. */
    list(bookId) {
        const book = textbookId.parse(bookId);
        return this.db.prepare(`SELECT ${audioColumns} FROM textbook_audio a JOIN files f ON f.file_id=a.file_id
      WHERE a.book_id=? AND a.retired_at IS NULL ORDER BY a.rowid`).all(book).map(row => lessonAudioFromRow(this.db, row));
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
        let linked = false;
        try {
            try {
                await link(temporary, join(this.workspace, path));
                linked = true;
            }
            catch (error) {
                if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST'))
                    throw error;
            }
        }
        finally {
            await unlink(temporary).catch(() => undefined);
        }
        try {
            const createdAt = Date.now();
            const recording = lessonAudioSchema.parse({ id, bookId: input.bookId, lessonId: lesson.id, pageIds: lesson.pageIds, title: input.title, description: input.description, filename: input.filename, path, sha256: digest, mediaType, byteLength: bytes.length, duration, createdAt });
            await this.bytesAsync(recording);
            runImmediateTransaction(this.db, () => {
                const fileId = registerFileMetadata(this.db, { path, sha256: digest, byteLength: bytes.length, mediaType, createdAt });
                if (this.db.prepare('SELECT 1 FROM textbook_audio WHERE audio_id=?').get(id)) {
                    this.db.prepare('UPDATE textbook_audio SET lesson_id=?,file_id=?,title=?,description=?,filename=?,duration_seconds=?,retired_at=NULL WHERE audio_id=?')
                        .run(`${input.bookId}:${lesson.id}`, fileId, input.title, input.description, input.filename, duration, id);
                }
                else {
                    this.db.prepare('INSERT INTO textbook_audio(audio_id,lesson_id,file_id,title,description,filename,duration_seconds,created_at) VALUES(?,?,?,?,?,?,?,?)')
                        .run(id, `${input.bookId}:${lesson.id}`, fileId, input.title, input.description, input.filename, duration, createdAt);
                    lesson.pageIds.forEach((pageId, position) => this.db.prepare('INSERT INTO audio_pages VALUES(?,?,?)').run(id, position, pageId));
                }
            });
        }
        catch (error) {
            if (linked)
                await unlink(join(this.workspace, path)).catch(() => undefined);
            throw error;
        }
        return this.list(input.bookId).find(item => item.id === id);
    }
    /** Retire a library association; admitted courses keep their original source reference. */
    remove(bookId, id) {
        this.db.prepare('UPDATE textbook_audio SET retired_at=? WHERE book_id=? AND audio_id=? AND retired_at IS NULL')
            .run(Date.now(), textbookId.parse(bookId), textbookId.parse(id));
    }
    assertAudioPath(recording) {
        if (!recording.path.startsWith(`.study/textbooks/${textbookId.parse(recording.bookId)}/audio/${recording.sha256}.`)) {
            throw new TextbookError('invalid', '音频来源与课本不一致');
        }
    }
    verifyAudioBytes(recording, bytes) {
        if (bytes.length !== recording.byteLength || hash(bytes) !== recording.sha256)
            throw new TextbookError('conflict', '音频原文件已改变，请重新导入');
        return bytes;
    }
    /** Read the exact retained original and reject file replacement or path escape. */
    bytes(recording) {
        this.assertAudioPath(recording);
        return this.verifyAudioBytes(recording, materialBytes(this.workspace, recording.path));
    }
    /** Asynchronously read the exact retained original without blocking the event loop. */
    async bytesAsync(recording) {
        this.assertAudioPath(recording);
        return this.verifyAudioBytes(recording, await materialBytesAsync(this.workspace, recording.path));
    }
    /** Read the latest transcript for this recording, marking a replaced source stale. */
    transcript(audioId, sha256) {
        const revision = latestTranscriptRevision(this.db, audioId);
        if (revision === undefined)
            return;
        const value = readTranscriptRows(this.db, audioId, revision);
        if (!value)
            return;
        return value.sha256 === sha256 ? value : { ...value, state: 'stale' };
    }
    /** Summarize transcript readiness for catalog rendering without transferring transcript text. */
    transcriptSummary(audioId, sha256) {
        const value = this.transcript(audioId, sha256);
        return value ? { state: value.state, revision: value.revision, segments: value.segments.length } : { state: 'none', revision: 0, segments: 0 };
    }
    receiptValue(raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.segments))
            return transcriptSchema.parse(parsed);
        const reference = parsed;
        if (typeof reference?.audioId !== 'string' || typeof reference.revision !== 'number' || !Number.isInteger(reference.revision))
            throw new Error('转写回执已损坏');
        const value = readTranscriptRows(this.db, reference.audioId, reference.revision);
        if (!value)
            throw new Error('转写回执引用的修订已丢失');
        return value;
    }
    /** Return a completed request before spending another model call. */
    transcriptReceipt(command) {
        const row = this.db.prepare('SELECT hash, result FROM learning_receipts WHERE id=?').get(hash(canonical(['transcript', command.audioId, command.requestId])));
        if (!row)
            return;
        if (row.hash !== hash(canonical(command)))
            throw new Error('同一次操作的内容已改变，请重新打开后重试');
        return this.receiptValue(String(row.result));
    }
    /** Write a new transcript revision and its retry receipt together. */
    saveTranscript(command, duration, generated) {
        const id = hash(canonical(['transcript', command.audioId, command.requestId]));
        const digest = hash(canonical(command));
        let saved;
        migrateTables(this.db, () => {
            const prior = this.db.prepare('SELECT hash, result FROM learning_receipts WHERE id=?').get(id);
            if (prior && prior.hash !== digest)
                throw new Error('同一次操作的内容已改变，请刷新后重试');
            const value = prior
                ? this.receiptValue(String(prior.result))
                : this.writeTranscript(command, duration, generated);
            if (!prior)
                this.db.prepare('INSERT INTO learning_receipts VALUES(?,?,?)').run(id, digest, JSON.stringify({ audioId: value.audioId, revision: value.revision }));
            saved = value;
        });
        return saved;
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
        saveTranscriptRows(this.db, transcript);
        return transcript;
    }
}
//# sourceMappingURL=audio-store.js.map