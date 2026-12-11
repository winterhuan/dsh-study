/** Textbook metadata records are SQLite projections. */
import type { DatabaseSync } from 'node:sqlite'
import { TextbookRecords } from './textbooks.ts'

/** Project textbook metadata records. */
export class StudentDocuments {
  readonly textbooks: TextbookRecords
  constructor(readonly db: DatabaseSync, workspace: string) { this.textbooks = new TextbookRecords(db, workspace) }
  read(path: string): unknown {
    if (path.startsWith('.study/textbooks/')) return this.textbooks.read(path)
    return undefined
  }
  write(path: string, raw: unknown): void {
    if (path.startsWith('.study/textbooks/')) return this.textbooks.write(path, raw)
    throw new Error('This path is not a Student textbook record.')
  }
}
