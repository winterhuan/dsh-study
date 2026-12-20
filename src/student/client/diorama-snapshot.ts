/** Browser-local PNG snapshots of the 3D growth diorama shared with the weekly review movie. */
import type { RewardTheme } from '../rewards/schema.ts'

const STORAGE_KEY = 'study-diorama-snapshots:v1'
const MAX_SNAPSHOT_CHARS = 400_000
const PNG_PREFIX = 'data:image/png;base64,'
const BASE64_BODY = /^[A-Za-z0-9+/]+={0,2}$/u
const MAX_STORED_SNAPSHOTS = 2

/** One locally stored diorama PNG snapshot and its real growth summary at capture time. */
export interface DioramaSnapshotRecord {
  /** Reward theme shown in the captured diorama. */
  theme: RewardTheme
  /** Safe PNG data URL captured from the WebGL canvas. */
  dataUrl: string
  /** Capture timestamp in milliseconds since the epoch. */
  capturedAt: number
  /** Number of unlocked collectibles visible when the snapshot was captured. */
  unlockedCount: number
}

function isRewardTheme(value: unknown): value is RewardTheme {
  return value === 'ocean' || value === 'forest' || value === 'space'
}

/**
 * Validate that a value is a bounded, safe PNG base64 data URL.
 * @param value - Candidate snapshot data URL.
 * @returns True when the value starts with the PNG data prefix, has valid base64 characters and fits the storage budget.
 */
export function isDioramaSnapshotDataUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_SNAPSHOT_CHARS || !value.startsWith(PNG_PREFIX)) return false
  const body = value.slice(PNG_PREFIX.length)
  return body.length > 0 && BASE64_BODY.test(body)
}

function isSnapshotRecord(value: unknown): value is DioramaSnapshotRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return isRewardTheme(record.theme)
    && isDioramaSnapshotDataUrl(record.dataUrl)
    && typeof record.capturedAt === 'number'
    && Number.isFinite(record.capturedAt)
    && typeof record.unlockedCount === 'number'
    && Number.isInteger(record.unlockedCount)
    && record.unlockedCount >= 0
}

function readRecords(): DioramaSnapshotRecord[] {
  try {
    if (typeof window === 'undefined') return []
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isSnapshotRecord)
  } catch {
    return []
  }
}

/**
 * Persist a validated diorama snapshot, overwriting the same theme and keeping at most the two most recent records.
 * Storage failures are swallowed so the interactive diorama is never affected.
 * @param record - Snapshot record to store.
 */
export function saveDioramaSnapshot(record: DioramaSnapshotRecord): void {
  if (!isSnapshotRecord(record)) return
  try {
    if (typeof window === 'undefined') return
    const existing = readRecords()
      .filter(item => item.theme !== record.theme)
      .sort((left, right) => right.capturedAt - left.capturedAt)
    const next = [record, ...existing].slice(0, MAX_STORED_SNAPSHOTS)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Local snapshot storage is best-effort and must never break the diorama interaction.
  }
}

/**
 * Read the newest stored diorama snapshot, optionally restricted to a preferred theme.
 * @param preferredTheme - Optional theme that must match the stored snapshot.
 * @returns The newest matching valid snapshot record, or undefined when none is available.
 */
export function readLatestDioramaSnapshot(preferredTheme?: RewardTheme): DioramaSnapshotRecord | undefined {
  const records = readRecords()
  const matching = preferredTheme ? records.filter(record => record.theme === preferredTheme) : records
  if (matching.length === 0) return undefined
  return [...matching].sort((left, right) => right.capturedAt - left.capturedAt)[0]
}
