/** Read-only Chinese writing portfolio displaying draft-to-revision growth without essay grading. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { StudentSessionId, WritingPortfolioEntry } from '../types.ts'
import { TextDiffView } from './client-utils.tsx'
import type { Translate } from './locales.ts'
import { diffLearnerText } from './text-diff.ts'
import css from './workbench.module.css'

/** Render first-draft vs latest-revision diffs for Chinese or English writing guidance submissions. */
export function WritingPortfolio({ entries, openSession, subject = 'chinese', t }: {
  entries: readonly WritingPortfolioEntry[]
  openSession(sessionId: StudentSessionId): void
  subject?: 'chinese' | 'english'
  t: Translate
}) {
  if (!entries.length) return null
  return <details className={css.writingFold}>
    <summary><strong>{t(subject === 'english' ? 'englishWritingPortfolioTitle' : 'writingPortfolioTitle')}</strong> · {entries.length}</summary>
    <div className={css.writingFoldBody}>
      <p className={css.muted}>{t(subject === 'english' ? 'englishWritingPortfolioHint' : 'writingPortfolioHint')}</p>
      <div className={css.stack}>
        {entries.map(item => {
          const revised = item.draftCount > 1 && item.firstDraft !== item.latestDraft
          return <article key={item.id} className={css.card}>
            <div className={css.between}>
              <strong>{item.title}</strong>
              <small className="study-tabular">{t('writingDraftCount').replace('{n}', String(item.draftCount))}{item.latestAt ? ` · ${new Date(item.latestAt).toLocaleDateString()}` : ''}</small>
            </div>
            {revised ? <>
              <small className={css.muted}>{t('writingRevisionDiff')}</small>
              <p aria-label={t('writingRevisionDiff')}><TextDiffView parts={diffLearnerText(item.firstDraft, item.latestDraft)} /></p>
            </> : <p>{item.latestDraft}</p>}
            <div className={css.filters}><Button size="sm" variant="ghost" onClick={() => openSession(item.sessionId)}>{t('writingOpenSession')}</Button></div>
          </article>
        })}
      </div>
    </div>
  </details>
}
