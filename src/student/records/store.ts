/** Protected entity storage with document projections for the existing Student client. */
import { LearningRewardStore } from '../rewards/store.ts'
import { LearningProfileStore } from '../profile/store.ts'
import { DatabaseSync } from 'node:sqlite'
import { chmodSync, lstatSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createHash } from 'node:crypto'
import { CourseStore } from './classroom.ts'
import type { OpenmaicInputObservation } from '../openmaic/feedback-schema.ts'
import type { FsVersion, FsTargetKey } from '@deepseek-ai/dsh-fs'
import type { StudyFiles } from '../files/read.ts'
import { StudentDocuments } from './documents.ts'
import { ensureDiagnosis, readDiagnosis, saveDiagnosis } from '../mistakes/diagnosis-store.ts'
import type { StoredMistakeDiagnosisJob } from '../mistakes/diagnosis.ts'
import { MistakeStore } from '../mistakes/store.ts'
import { mistakeLinkKey, mistakeSchema } from '../mistakes/schema.ts'
import { catalogLinkMigration, publishedBook } from '../knowledge/migration.ts'
import { knowledgeIndexSchema, type KnowledgeIndex } from '../knowledge/schema.ts'
import { bookSchema } from '../textbooks/schema.ts'
import { LessonAudioStore } from '../knowledge/audio-store.ts'
import { SchoolPaperStore } from '../exams/school-store.ts'
import { ExamStore } from '../exams/store.ts'
import { WorkbookStore } from '../workbooks/store.ts'
import { beginWorkspace, finishWorkspace } from './upgrade.ts'
import { ensureSections } from '../workbooks/section-tables.ts'
import { stageMistakes } from '../mistakes/legacy.ts'
import { readDirectory } from './directory.ts'
import { scopeHistory, type HistoryScope } from '../profile/history.ts'
import type { LearningEvidence } from '../profile/schema.ts'
import type { StudentSessionId } from '../types.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import { recordEvidence } from './evidence.ts'
import { QuestionBank } from '../bank/store.ts'
import { graphCommand } from '../knowledge/graph-remote.ts'
import type { GraphCommand } from '../knowledge/graph-schema.ts'
import { KnowledgePointCatalog } from '../knowledge/catalog.ts'
import { VocabularyStore } from '../vocabulary/store.ts'
import { ChineseWordbookStore } from '../chinese-wordbook/store.ts'
import { MathNotebookStore } from '../math-notebook/store.ts'
import { PracticeStore } from '../practice/store.ts'
import { CadenceStore } from '../cadence/store.ts'
import { ReadingStore } from '../reading/store.ts'
import { migrateTables, runImmediateTransaction } from '../shared-io.ts'

/** Observed versions prevent stale operations from replacing newer entities. */
export interface RecordChange { path: string; body: string; expected: string | null }
interface Row { path: string; body: string; revision: number }
const json = JSON.stringify
const legacyRecordPath = /^\.study\/(?:settings\.json$|state\.json$|collections\.json$|(?:worksheets|plans|archives|backups)(?:\/|$))/u
const legacyGrades = ['', '一年级', '二年级', '三年级', '四年级', '五年级', '六年级'] as const

function extractLegacyProfile(raw: string): { name: string; grade: string } | undefined {
  let parsed: unknown
  try { parsed = JSON.parse(raw) } catch { return undefined }
  const profile = parsed && typeof parsed === 'object' && 'profile' in parsed ? (parsed as { profile?: unknown }).profile : undefined
  if (!profile || typeof profile !== 'object') return undefined
  const r = profile as Record<string, unknown>
  const name = typeof r.nickname === 'string' ? r.nickname.trim().slice(0, 40) : ''
  const region = typeof r.region === 'string' ? r.region.trim() : ''
  const system = r.schoolSystem === 'five-four' ? '五四学制' : r.schoolSystem === 'six-three' ? '六三制' : ''
  const n = typeof r.grade === 'number' && Number.isInteger(r.grade) && r.grade >= 1 ? r.grade : 0
  const gradeLabel = n >= 1 && n <= 6 ? legacyGrades[n]! : n > 6 ? `${n}年级` : ''
  const termLabel = r.term === 'first' ? '上册' : r.term === 'second' ? '下册' : ''
  const grade = [region, system, `${gradeLabel}${termLabel}`].filter(Boolean).join(' · ').slice(0, 40)
  return name || grade ? { name, grade } : undefined
}
/** Upgrade older records to relational v5 storage and prevent older clients from reopening it. */
export class StudentRecordStore {
  private readonly db: DatabaseSync
  private readonly documents: StudentDocuments
  private readonly courses: CourseStore
  private readonly readCache = new Map<string, Row>()
  private readVersion = ''
  readonly mistakes: MistakeStore
  readonly audio: LessonAudioStore
  readonly learningProfile: LearningProfileStore
  readonly learningRewards: LearningRewardStore
  readonly school: SchoolPaperStore
  readonly exams: ExamStore
  readonly bank: QuestionBank
  readonly workbooks: WorkbookStore
  readonly knowledgePoints: KnowledgePointCatalog
  readonly vocabulary: VocabularyStore
  readonly chineseWordbook: ChineseWordbookStore
  readonly mathNotebook: MathNotebookStore
  readonly practice: PracticeStore
  readonly cadence: CadenceStore
  readonly reading: ReadingStore
  constructor(readonly path: string, readonly workspace = dirname(path), priorDirectories: readonly KnowledgeIndex[] = []) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    if (existsSync(path) && lstatSync(path).isSymbolicLink()) throw new Error('Student database must not be a symbolic link.')
    this.db = new DatabaseSync(path)
    chmodSync(path, 0o600)
    try {
      const { upgrading, references, initialized } = beginWorkspace(this.db)
      const pending = upgrading ? stageMistakes(this.db) : undefined
      this.knowledgePoints = new KnowledgePointCatalog(this.db)
      ensureSections(this.db)
      this.courses = new CourseStore(this.db, workspace)
      this.documents = new StudentDocuments(this.db, workspace)
      this.mistakes = new MistakeStore(this.db, workspace, () => json(this.courseOwner()))
      const ownerKey = json(this.courseOwner())
      const missing = this.db.prepare(`SELECT DISTINCT b.book_id, b.subject_id AS subject FROM textbooks b
        JOIN textbook_concepts c ON c.book_id=b.book_id AND c.retired_at IS NULL
        LEFT JOIN textbook_knowledge_points s ON s.book_id=c.book_id AND s.concept_id=c.concept_id AND s.owner=?
        WHERE s.knowledge_point_id IS NULL AND b.subject_id!='other'`).all(ownerKey)
      for (const row of missing) {
        const index = knowledgeIndexSchema.parse(this.documents.read(`.study/textbooks/${row.book_id}/knowledge.json`))
        const subject = bookSchema.shape.subject.parse(row.subject)
        if (subject !== 'other') this.knowledgePoints.registerTextbookIndex(ownerKey,subject,index)
      }
      if (upgrading) {
        for (const row of this.db.prepare('SELECT DISTINCT owner,book_id FROM textbook_knowledge_points').all()) {
          this.knowledgePoints.refreshSources(String(row.owner),String(row.book_id))
        }
      }
      const rows = WorkbookStore.openRows(this.db, this.knowledgePoints)
      this.workbooks = new WorkbookStore(this.db, this.mistakes, this.knowledgePoints, rows)
      pending?.prepare(this.mistakes.data,ownerKey,this.workbooks)
      this.school = new SchoolPaperStore(this.db, this.mistakes)
      this.exams = new ExamStore(this.db, workspace, this.mistakes)
      this.bank = new QuestionBank(this.db,this.knowledgePoints,this.mistakes,this.exams)
      if (upgrading) {
        for (const before of [...references,...priorDirectories]) {
          const after = readDirectory(this.db,before.bookId)
          if (!after || before.review.candidateSha256 === after.review.candidateSha256) continue
          const { bookId,pages,lessons,concepts } = before
          if (recordHash(json({ bookId,pages,lessons,concepts })) !== before.review.candidateSha256) throw new Error('Invalid legacy review digest')
          pending?.translate(this.migrateLinks(before,after,false))
        }
        const current = new Map<string, ReturnType<typeof publishedBook>>()
        for (const w of this.workbooks.snapshot(ownerKey).books) {
          if (w.archived) continue
          const index = readDirectory(this.db,w.bookId)
          if (!index) continue
          const book = bookSchema.parse(this.documents.read(`.study/textbooks/${w.bookId}/book.json`))
          const printed = new Map(this.db.prepare('SELECT page_id,printed_page FROM pages WHERE book_id=?').all(w.bookId).map(p => [String(p.page_id),String(p.printed_page)]))
          const catalog = publishedBook(book,index,printed)
          current.set(book.id,catalog)
          this.workbooks.reconcile(w,catalog)
        }
        pending?.finish(this.mistakes.data,ownerKey)
        this.bank.review.importWorkbook(ownerKey,this.workbooks,current)
      }
      ensureDiagnosis(this.db, ownerKey)
      this.audio = new LessonAudioStore(this.db, workspace)
      this.learningProfile = new LearningProfileStore(this.db)
      this.learningRewards = new LearningRewardStore(this.db)
      this.vocabulary = new VocabularyStore(this.db)
      this.chineseWordbook = new ChineseWordbookStore(this.db)
      this.mathNotebook = new MathNotebookStore(this.db)
      this.practice = new PracticeStore(this.db,this.mistakes)
      this.cadence = new CadenceStore(this.db)
      this.reading = new ReadingStore(this.db)
      this.unifyProfile()
      if (initialized && this.db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='review_receipts'").get()
        && !this.db.prepare('SELECT 1 FROM review_receipts LIMIT 1').get()) this.db.exec('DROP TABLE review_receipts')
      finishWorkspace(this.db,initialized)
    } catch (error) {
      if (this.db.isTransaction) this.db.exec('ROLLBACK')
      this.db.close()
      throw error
    }
  }
  transaction<T>(fn: () => T) { return runImmediateTransaction(this.db, fn) }
  scopedEvidence(rows:LearningEvidence[], books:KnowledgeBook[], filter:HistoryScope) {
    return scopeHistory(this.db,json(this.courseOwner()),rows,books,filter)
  }
  answerEvidence(session: StudentSessionId, contexts: LearningEvidence[]) {
    return recordEvidence(this.db,json(this.courseOwner()),session,contexts)
  }
  graph(command: GraphCommand) {
    return graphCommand(this.db,json(this.courseOwner()),command)
  }
  private migrateLinks(before: KnowledgeIndex, after: KnowledgeIndex, publication: boolean) {
    if (before.bookId !== after.bookId) throw new Error('Historical catalog belongs to another book.')
    const book = bookSchema.parse(this.documents.read(`.study/textbooks/${after.bookId}/book.json`))
    const printed = new Map(this.db.prepare('SELECT page_id, printed_page FROM pages WHERE book_id=?').all(book.id).map(p => [String(p.page_id), String(p.printed_page ?? '')]))
    const migrate = catalogLinkMigration(book, before, after, printed, publication)
    this.workbooks.migrateCatalog(publishedBook(book, after, printed), publishedBook(book, before, printed), migrate, publication)
    for (const { question, revision } of this.mistakes.questionsWithRevision()) {
      if (!question.confirmed || !question.links.some(l => l.bookId === book.id)) continue
      const mapped = question.links.map(migrate)
      if (mapped.every((link, i) => link === question.links[i])) continue
      const links = [...new Map(mapped.map(link => [mistakeLinkKey(link), link])).values()]
      this.mistakes.writeSourceInTransaction('question/' + question.id, `catalog-${revision}-${after.review.candidateSha256.slice(0, 24)}`, { revision, links }, mistakeSchema.parse({ ...question, links }))
    }
    return migrate
  }
  private runMigrationOnce(key: string, fn: () => void): void {
    const done = () => !!this.db.prepare('SELECT 1 FROM storage_metadata WHERE key=?').get(key)
    if (done()) return
    migrateTables(this.db, () => {
      if (done()) return
      fn()
      this.db.prepare("INSERT INTO storage_metadata VALUES (?,'1')").run(key)
    })
  }
  /** Merge legacy term-settings profile fields into learning_profiles once and drop the duplicate copy. */
  private unifyProfile(): void {
    if (!this.db.prepare("SELECT 1 FROM pragma_table_info('terms') WHERE name='settings_json'").get()) return
    this.runMigrationOnce('profile-unified-v1', () => {
      for (const row of this.db.prepare("SELECT learner_id, term_id, settings_json FROM terms WHERE settings_json <> '{}'").all()) {
        const legacy = extractLegacyProfile(String(row.settings_json))
        if (!legacy) throw new Error('无法迁移学期设置，已保留原库')
        const owner = json({ learnerId: String(row.learner_id), termId: String(row.term_id) })
        const current = this.learningProfile.read(owner)
        const name = current.fields.name || legacy.name, grade = current.fields.grade || legacy.grade
        if (name !== current.fields.name || grade !== current.fields.grade) {
          this.learningProfile.command(owner, { action: 'save', revision: current.revision, fields: { ...current.fields, name, grade } })
        }
      }
      this.db.exec("UPDATE terms SET settings_json='{}' WHERE settings_json <> '{}'; DELETE FROM record_revisions WHERE path='.study/settings.json'")
    })
    if (!this.db.prepare("SELECT 1 FROM terms WHERE settings_json <> '{}'").get()) this.db.exec('ALTER TABLE terms DROP COLUMN settings_json')
  }
  /** Remove only the superseded learning data on first use by the new Host. */
  cutover(): void {
    this.runMigrationOnce('interactive-course-cutover', () => {
      this.db.exec("DELETE FROM record_revisions WHERE path NOT LIKE '.study/textbooks/%'; DELETE FROM storage_metadata WHERE key LIKE '.study/activity-context/%'")
      this.verifyIntegrity()
      rmSync(join(dirname(this.path), 'backups'), { recursive: true, force: true })
      const study = join(this.workspace, '.study')
      if (lstatSync(study, { throwIfNoEntry: false })?.isDirectory()) {
        const retired = new Set(['backups', 'blocks', 'plans', 'worksheets', 'archives', 'requests', 'course-sources', 'activity-context', 'cleanup', 'settings.json', 'state.json', 'v1-original.json', 'collections.json', 'openmaic-lessons.json', 'openmaic-cookies.txt', 'openmaic-headers.txt', 'openmaic-generate-resp.json', 'openmaic-poll.json'])
        for (const name of readdirSync(study)) {
          if (retired.has(name) || /^state\.json\.bak-\d+$/u.test(name)) rmSync(join(study, name), { recursive: true, force: true })
        }
      }
    })
  }
  /** Save the selected material with its course before contacting the provider. */
  admitInteractive(id: string, admission: unknown, source: string, lesson: unknown, images: { filename: string; data: string }[] = []): void {
    this.courses.admit(id, admission, source, lesson, images)
  }
  /** The current profile is optional. Unprofiled courses use a workspace-specific identity. */
  courseOwner() {
    const row = this.db.prepare('SELECT learner_id,active_term_id FROM workspace_settings WHERE singleton=1').get()
    return { learnerId: row ? String(row.learner_id) : recordHash(this.workspace).slice(0, 40), termId: row ? String(row.active_term_id) : 'default' }
  }
  interactive(id: string) {
    return this.courses.interactive(id)
  }
  interactiveCards() { return this.courses.cards(this.courseOwner()) }
  /** All cached classroom evidence for the active learner; sidebar card limits do not discard history. */
  interactiveEvidence() { return this.courses.evidence(this.courseOwner()) }
  saveInteractive(id: string, column: 'lesson' | 'result', value: unknown, observations?: OpenmaicInputObservation[]) {
    this.courses.save(id, column, value, observations)
  }
  /** Drop cached upload image payloads once a course has reached ready state. */
  clearInteractiveImages(id: string): void {
    this.courses.clearImages(id)
  }
  /** Read or save bounded provider job metadata for the admitted course. */
  job(id: string, payload?: unknown): unknown {
    return this.courses.job(id, payload)
  }
  /** Claim the original question capture once for its course. */
  questionCapture(key: string, payload?: unknown): unknown {
    return this.courses.questionCapture(key, payload)
  }

  diagnosisJob() {
    return readDiagnosis(this.db, json(this.courseOwner()))
  }
  saveDiagnosis(owner: string, job: StoredMistakeDiagnosisJob) {
    saveDiagnosis(this.db, owner, job)
  }
  close(): void { this.db.close() }
  verifyIntegrity(): void {
    if (this.db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' || this.db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Student database integrity check failed.')
  }
  get initialized(): boolean { return true }
  /** Lightweight change token reflecting both local and cross-connection SQLite commits. */
  changeToken(): string {
    return `${this.db.prepare('PRAGMA data_version').get()?.data_version}:${this.db.prepare('SELECT total_changes() AS changes').get()?.changes}`
  }
  /** Toggle SQLite query_only mode so read-only verification and guardrails fail immediately on any write. */
  setQueryOnly(enabled: boolean): void {
    this.db.exec(enabled ? 'PRAGMA query_only = ON' : 'PRAGMA query_only = OFF')
  }
  read(path: string): Row | undefined {
    // Both this connection's writes and commits from other connections invalidate projections.
    const version = this.changeToken()
    if (version !== this.readVersion) {
      this.readVersion = version
      this.readCache.clear()
      this.documents.textbooks.clearReadCache()
    }
    const cached = this.readCache.get(path)
    if (cached) return { ...cached }
    const value = this.documents.read(path)
    if (value === undefined) return undefined
    const row = { path, body: json(value), revision: Number(this.db.prepare('SELECT revision FROM record_revisions WHERE path=?').get(path)?.revision ?? 1) }
    this.readCache.set(path, row)
    return { ...row }
  }
  private listRevisionPaths(prefix: string): string[] {
    if (!prefix) return this.db.prepare('SELECT path FROM record_revisions ORDER BY path').all().map(row => String(row.path))
    const upper = prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1)
    return this.db.prepare('SELECT path FROM record_revisions WHERE path >= ? AND path < ? ORDER BY path').all(prefix, upper).map(row => String(row.path))
  }
  rows(prefix = '.study/'): Row[] {
    return this.listRevisionPaths(prefix).flatMap(path => { const value = this.read(path); return value ? [value] : [] })
  }
  commit(changes: readonly RecordChange[], snapshot?: readonly { path: string; revision: number }[]): void {
    runImmediateTransaction(this.db, () => {
      if (snapshot && json(this.rows().map(({ path, revision }) => ({ path, revision }))) !== json(snapshot)) throw new Error('Student records changed during validation. Retry the original operation.')
      const paths = new Set<string>()
      for (const change of changes) {
        if (!formalRecordPath(change.path) || change.path.split('/').some(part => part === '..' || part === '.')) throw new Error('Invalid Student record path.')
        if (Buffer.byteLength(change.body) > 8_388_608 || paths.has(change.path)) throw new Error('Duplicate or oversized Student record.')
        paths.add(change.path)
        const current = this.db.prepare('SELECT revision FROM record_revisions WHERE path=?').get(change.path)
        if ((current ? String(current.revision) : null) !== change.expected) throw new Error('Student records changed. Read the current entity before continuing.')
      }
      for (const change of changes) {
        const indexPath = /^\.study\/textbooks\/([^/]+)\/knowledge\.json$/u.exec(change.path)
        const prior = indexPath && this.documents.read(change.path)
        const value = JSON.parse(change.body)
        this.documents.write(change.path, value)
        if (indexPath) {
          const index = knowledgeIndexSchema.parse(value)
          const book = bookSchema.parse(this.documents.read(`.study/textbooks/${index.bookId}/book.json`))
          if (book.subject !== 'other') this.knowledgePoints.registerTextbookIndex(json(this.courseOwner()),book.subject,index)
        }
        if (indexPath && prior) {
          const before = knowledgeIndexSchema.parse(prior), after = knowledgeIndexSchema.parse(value)
          if (before.review.candidateSha256 !== after.review.candidateSha256) {
            this.migrateLinks(before,after,true)
          }
        }
        this.db.prepare('INSERT INTO record_revisions VALUES(?,1) ON CONFLICT(path) DO UPDATE SET revision=revision+1').run(change.path)
      }
    })
  }
  chapterCoursesByBook(): Map<string, { id: string; chapterId: string; title: string; state: string }[]> {
    const byBook = new Map<string, { id: string; chapterId: string; title: string; state: string }[]>()
    for (const row of this.interactiveCards()) {
      const { id, title, selection } = JSON.parse(String(row.admission))
      if (!selection?.bookId || !selection?.target?.lessonId) continue
      const entry = { id, title, chapterId: selection.target.lessonId, state: JSON.parse(String(row.lesson)).status }
      const list = byBook.get(selection.bookId)
      if (list) list.push(entry)
      else byBook.set(selection.bookId, [entry])
    }
    return byBook
  }
  chapterCourses(bookId: string): { id: string; chapterId: string; title: string; state: string }[] {
    return this.chapterCoursesByBook().get(bookId) ?? []
  }
  files(source: StudyFiles): StudyFiles {
    const { remove: _remove, ...uncached } = source
    return {
      ...uncached,
      writeBatch: async (changes, signal) => { signal.throwIfAborted(); this.commit(changes) },
      stat: async (path, signal) => {
        signal.throwIfAborted()
        if (legacyRecordPath.test(path)) return undefined
        if (!formalRecordPath(path) && !path.startsWith('.study/course-sources/')) return source.stat(path, signal)
        const row = this.read(path)
        return row ? { type: 'file', size: Buffer.byteLength(row.body), targetKey: `${this.path}:${path}` as FsTargetKey, version: String(row.revision) as FsVersion } : undefined
      },
      list: async (path, signal) => {
        signal.throwIfAborted()
        if (legacyRecordPath.test(path)) return []
        const entries = new Map<string, 'file' | 'directory'>()
        if (!formalRecordPath(`${path}/`)) for (const entry of await source.list(path, signal)) {
          if (!legacyRecordPath.test(`${path}/${entry.name}`)) entries.set(entry.name, entry.type === 'directory' ? 'directory' : 'file')
        }
        // Directory enumeration needs names, not every descendant's validated JSON projection.
        const prefix = `${path}/`
        for (const fullPath of this.listRevisionPaths(prefix)) {
          const tail = fullPath.slice(prefix.length)
          entries.set(tail.split('/')[0]!, tail.includes('/') ? 'directory' : 'file')
        }
        return [...entries].map(([name, type]) => ({ name, type }))
      },
      read: async (path, signal, limit) => {
        signal.throwIfAborted()
        if (legacyRecordPath.test(path)) throw new Error('Legacy Student learning records have been retired.')
        if (!formalRecordPath(path) && !path.startsWith('.study/course-sources/')) return source.read(path, signal, limit)
        const row = this.read(path)
        if (!row || Buffer.byteLength(row.body) > limit) throw new Error('Missing or oversized Student record.')
        return Buffer.from(row.body)
      },
      write: async (path, body, intent, signal) => {
        signal.throwIfAborted()
        if (legacyRecordPath.test(path)) throw new Error('Use Student Host operations to save records.')
        if (!formalRecordPath(path)) { if (!source.write) throw new Error('Workspace writes are unavailable.'); return source.write(path, body, intent, signal) }
        this.commit([{ path, body, expected: 'version' in intent ? String(intent.version) : null }])
        return String(this.read(path)!.revision) as FsVersion
      },
    }
  }
}
/** Content fingerprints and stable workspace keys share SHA-256. */
export function recordHash(body: string): string { return createHash('sha256').update(body).digest('hex') }
/** Only entity metadata enters SQLite; textbook bytes remain workspace files. */
export function formalRecordPath(path: string): boolean {
  return /^\.study\/(?:openmaic-lessons\.json|(?:blocks|requests|activity-context)\/.*|textbooks\/(?:\.review\/ledger\.json|[^/]+\/(?:(?:book|knowledge|processing)\.json|pages\/[^/]+\/page\.json|(?:processing|reviews)\/[a-zA-Z0-9_./-]+\.json)))$/u.test(path)
}
