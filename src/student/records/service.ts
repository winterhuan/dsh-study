/** Host-owned relational records; source materials remain workspace files. */
import { Service, type Context } from '@deepseek-ai/cordis'
import { existsSync, realpathSync, mkdirSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, relative, isAbsolute } from 'node:path'
import type { ToolExecution } from '@deepseek-ai/dsh-tools'
import { StudentRecordStore, recordHash, type RecordChange } from './store.ts'

type Execution = Pick<ToolExecution, 'agent' | 'signal'>
declare module '@deepseek-ai/cordis' { interface Context { /** Protected transactional learning records. */ studentRecords: StudentRecords } }
const contains = (root: string, path: string) => { const rel = relative(root, path); return rel === '' || !rel.startsWith('..') && !isAbsolute(rel) }
/** One database per canonical workspace; disposal closes every connection. */
export class StudentRecords extends Service {
  private readonly stores = new Map<string, StudentRecordStore>()
  private readonly operations = new Map<string, Promise<unknown>>()
  private stopping = false
  private readonly lifetime: Context['fiber']
  readonly root: string
  constructor(ctx: Context, config: { root?: string } = {}) {
    super(ctx, 'studentRecords')
    this.lifetime = ctx.fiber
    const root = config.root ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'student-records')
    mkdirSync(root, { recursive: true, mode: 0o700 })
    this.root = realpathSync(root)
    ctx.effect(() => async () => { this.stopping = true; await Promise.allSettled([...this.operations.values()]); for (const store of this.stores.values()) store.close() }, 'student: SQLite')
  }
  /** Serialize workspace business operations and finish admitted work before closing SQLite. */
  async run<T>(workspace: string, operation: () => Promise<T>): Promise<T> {
    if (this.stopping || this.lifetime.uid === null) throw new Error('Student is stopping. Continue after the Host restarts.')
    const owner = realpathSync(workspace), previous = this.operations.get(owner)
    const next = (previous ? previous.catch(() => undefined) : Promise.resolve()).then(operation)
    this.operations.set(owner, next)
    try { return await next } finally { if (this.operations.get(owner) === next) this.operations.delete(owner) }
  }
  /** Existing stores are read without importing or creating business records. */
  current(workspace: string): StudentRecordStore {
    const owner = realpathSync(workspace)
    let store = this.stores.get(owner)
    const path = join(this.root, recordHash(owner), 'records.sqlite')
    if (!store) {
      store = new StudentRecordStore(path, owner)
      try { store.cutover() } catch (error) { store.close(); throw error }
      this.stores.set(owner, store)
    }
    return store
  }
  /** Reject normal learning writes when the database is inside an agent-writable root. */
  assertProtected(exec: Execution): string {
    if (!exec.agent?.session.header.cwd) throw new Error('Open a main Student workspace.')
    const workspace = realpathSync(exec.agent.session.header.cwd)
    const policy = exec.agent.ctx.get('sandboxPolicy')?.resolve({ session: exec.agent.session })
    if (!policy || policy.mode === 'danger-full-access') throw new Error('Use workspace-write or read-only mode for protected Student records.')
    for (const root of [workspace, policy.workspaceRoot, ...(policy.additionalWritableRoots ?? []), tmpdir(), ...(existsSync('/tmp') ? ['/tmp'] : [])]) {
      if (contains(realpathSync(root), this.root)) throw new Error('Student data must be outside all agent-writable directories.')
    }
    return workspace
  }
  /** Application records are written only through the protected Host. */
  assertLegacyWrite(_workspace: string): never { throw new Error('Use Student Host operations to save records.') }
  /** Create a fresh schema without importing workspace JSON or prior databases. */
  ensure(exec: Execution): StudentRecordStore { return this.current(this.assertProtected(exec)) }
  /** Commit textbook metadata; retired learning documents cannot be written. */
  async commit(store: StudentRecordStore, changes: readonly RecordChange[], signal: AbortSignal): Promise<void> {
    if (!changes.every(change => change.path.startsWith('.study/textbooks/'))) throw new Error('Only textbook metadata can be saved through file operations.')
    signal.throwIfAborted()
    store.commit(changes)
  }
}
