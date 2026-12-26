/** Protected profile edits use optimistic revisions; assessments refer to native attempts. */
import type { DatabaseSync } from 'node:sqlite'
import { personalProfileSchema, assessmentSchema, type PersonalProfile, type ProfileCommand, type LearningAssessment } from './schema.ts'

export class LearningProfileStore {
  constructor(private readonly db: DatabaseSync) {
    db.exec('CREATE TABLE IF NOT EXISTS learning_profiles (owner TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS learning_assessments (owner TEXT NOT NULL, session_id TEXT NOT NULL, attempt_id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(owner,session_id,attempt_id)) STRICT')
  }
  read(owner: string): PersonalProfile {
    const row = this.db.prepare('SELECT revision,body FROM learning_profiles WHERE owner=?').get(owner)
    if (!row) return { revision: 0, fields: { name: '', grade: '', progress: '', goal: '' }, notes: [], lastCourseId: null }
    const profile = personalProfileSchema.parse({ ...JSON.parse(String(row.body)), revision: row.revision })
    // Recover older launches without overwriting completions or counting result reads.
    const opened = Object.keys(profile.courseOpenedAt ?? {})
    if (profile.lastCourseId) opened.push(profile.lastCourseId)
    for (const id of opened) (profile.courseProgress ??= {})[id] ??= 'active'
    return profile
  }
  private write(owner: string, value: PersonalProfile, edit = true): PersonalProfile {
    const saved = { ...value, revision: edit ? value.revision + 1 : value.revision }
    const row = this.db.prepare('INSERT INTO learning_profiles(owner,revision,body) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET revision=excluded.revision,body=excluded.body WHERE learning_profiles.revision=?').run(owner, saved.revision, JSON.stringify(saved), value.revision)
    if (!row.changes) throw new Error('学习档案已更新，请刷新后核对草稿再保存')
    return saved
  }
  command(owner: string, command: ProfileCommand): PersonalProfile {
    const current = this.read(owner)
    if (command.action !== 'note' && command.revision !== current.revision) throw new Error('学习档案已更新，请刷新后核对草稿再保存')
    if (command.action === 'course-progress') {
      const courseProgress = { ...current.courseProgress }
      if (command.state === 'clear') delete courseProgress[command.id]
      else courseProgress[command.id] = command.state
      return this.write(owner, { ...current, courseProgress })
    }
    if (command.action === 'lesson-progress') {
      const currentLessons = { ...current.currentLessons }, completedLessons = { ...current.completedLessons }
      if (command.state === 'active') currentLessons[command.subject] = command.id
      else if (currentLessons[command.subject] === command.id) delete currentLessons[command.subject]
      if (command.state === 'done') completedLessons[command.id] = Date.now()
      else delete completedLessons[command.id]
      return this.write(owner, { ...current, currentLessons, completedLessons })
    }
    if (command.action === 'save') {
      return this.write(owner, { ...current, fields: command.fields })
    }
    const prior = current.notes.find(note => note.id === command.id)
    if (prior) {
      if (prior.text !== command.text) throw new Error('观察记录的请求身份已用于其他内容')
      return current
    }
    if (current.notes.length >= 500) throw new Error('观察记录已达到 500 条，请将新的补充写入近期学习目标')
    return this.write(owner, { ...current, notes: [...current.notes, { id: command.id, text: command.text, at: Date.now() }] })
  }
  private touchCourse(owner: string, key: 'courseOpenedAt' | 'courseSyncedAt', id: string, extra?: Partial<PersonalProfile>): void {
    const current = this.read(owner)
    const map = Object.fromEntries(Object.entries({ ...(current[key] ?? {}), [id]: Date.now() }).sort((a, b) => b[1] - a[1]).slice(0, 50))
    if (key === 'courseOpenedAt') (current.courseProgress ??= {})[id] ??= 'active'
    this.write(owner, { ...current, ...extra, [key]: map }, false)
  }
  opened(owner: string, id: string): void { this.touchCourse(owner, 'courseOpenedAt', id, { lastCourseId: id }) }
  synced(owner: string, id: string): void { this.touchCourse(owner, 'courseSyncedAt', id) }
  assess(owner: string, sessionId: string, assessment: LearningAssessment): void {
    const prior = this.assessment(owner, sessionId, assessment.attemptId)
    if (prior) {
      if (JSON.stringify(prior) !== JSON.stringify(assessment)) throw new Error('This attempt already has an assessment; retain the original and evaluate a new attempt.')
      return
    }
    this.db.prepare('INSERT INTO learning_assessments VALUES(?,?,?,?)').run(owner, sessionId, assessment.attemptId, JSON.stringify(assessment))
  }
  assessment(owner: string, sessionId: string, attemptId: string): LearningAssessment | undefined {
    const row = this.db.prepare('SELECT body FROM learning_assessments WHERE owner=? AND session_id=? AND attempt_id=?').get(owner, sessionId, attemptId)
    return row ? assessmentSchema.parse(JSON.parse(String(row.body))) : undefined
  }
  assessmentsForSession(owner: string, sessionId: string): Map<string, LearningAssessment> {
    const map = new Map<string, LearningAssessment>()
    for (const row of this.db.prepare('SELECT attempt_id,body FROM learning_assessments WHERE owner=? AND session_id=?').all(owner, sessionId) as { attempt_id: string; body: string }[]) {
      map.set(String(row.attempt_id), assessmentSchema.parse(JSON.parse(String(row.body))))
    }
    return map
  }
}
