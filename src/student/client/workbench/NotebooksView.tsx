/** Unified subject notebooks container inside the right-hand Study Workbench. */
import { lazy, Suspense, type ReactNode } from 'react'
import { SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { StudentSessionId } from '../../types.ts'
import type { LearningProfileView } from '../../profile/schema.ts'
import type { TutoringSelection } from '../../tutoring/schema.ts'
import type { TtsReply, TtsRequest } from '../../tts/config.ts'
import type { VocabularyActions } from '../vocabulary-actions.ts'
import type { ChineseWordbookActions } from '../chinese-wordbook-actions.ts'
import type { MathNotebookActions } from '../math-notebook-actions.ts'
import type { WordbookTab } from '../workbench-nav.ts'
import type { Translate } from '../locales.ts'
import css from '../workbench.module.css'

const LazyVocabularyPanel = lazy(() =>
  import('../vocabulary-panel.tsx').then(mod => ({ default: mod.VocabularyPanel })),
)
const LazyChineseWordbookPanel = lazy(() =>
  import('../chinese-wordbook-panel.tsx').then(mod => ({ default: mod.ChineseWordbookPanel })),
)
const LazyMathNotebookPanel = lazy(() =>
  import('../math-notebook-panel.tsx').then(mod => ({ default: mod.MathNotebookPanel })),
)

export interface NotebooksViewProps {
  sessionId: StudentSessionId
  visible: boolean
  isNotebooks: boolean
  useResource: PropsRuntime<'student.desk'>['useResource']
  wordbookTab: WordbookTab
  onSelectWordbookTab: (tab: WordbookTab) => void
  profile: LearningProfileView | undefined
  vocabulary?: VocabularyActions | undefined
  chineseWordbook?: ChineseWordbookActions | undefined
  mathNotebook?: MathNotebookActions | undefined
  canStartTutoring: boolean
  launchSelection: (sid: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>
  openKnowledgeLesson?: ((sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string) => void) | undefined
  openExams?: (() => void) | undefined
  synthesizeSpeech?: ((sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  loadingFallback: ReactNode
  notify: (message: string, success: boolean) => void
  t: Translate
}

/** Lazy-loaded English, Chinese, and Math subject notebook tabs. */
export function NotebooksView({
  sessionId,
  visible,
  isNotebooks,
  useResource,
  wordbookTab,
  onSelectWordbookTab,
  profile,
  vocabulary,
  chineseWordbook,
  mathNotebook,
  canStartTutoring,
  launchSelection,
  openKnowledgeLesson,
  openExams,
  synthesizeSpeech,
  loadingFallback,
  notify,
  t,
}: NotebooksViewProps) {
  const tabs: Array<{ value: WordbookTab; label: string }> = [
    ...(vocabulary ? [{ value: 'english' as const, label: t('wordbookTabEnglish') }] : []),
    ...(chineseWordbook ? [{ value: 'chinese' as const, label: t('wordbookTabChinese') }] : []),
    ...(mathNotebook ? [{ value: 'math' as const, label: t('wordbookTabMath') }] : []),
  ]
  const activeTab = tabs.some(item => item.value === wordbookTab) ? wordbookTab : tabs[0]!.value
  const commonNotebookProps = {
    useResource,
    sessionId,
    visible,
    notify,
    t,
    ...(canStartTutoring ? { startTutoring: launchSelection } : {}),
    ...(openKnowledgeLesson ? { openKnowledgeLesson } : {}),
  }

  return (
    <div hidden={!isNotebooks} className={css.stack}>
      {tabs.length > 1 && (
        <SegmentedControl
          id="workbench-wordbook-tabs"
          label={t('wordbookUnifiedTitle')}
          value={activeTab}
          onChange={onSelectWordbookTab}
          options={tabs}
        />
      )}
      {vocabulary && activeTab === 'english' && (
        <Suspense fallback={loadingFallback}>
          <LazyVocabularyPanel
            {...commonNotebookProps}
            states={profile?.english?.vocabularyStates}
            learnerGrade={profile?.profile.fields.grade}
            synthesizeSpeech={synthesizeSpeech}
            active={isNotebooks && activeTab === 'english'}
            actions={vocabulary}
          />
        </Suspense>
      )}
      {chineseWordbook && activeTab === 'chinese' && (
        <Suspense fallback={loadingFallback}>
          <LazyChineseWordbookPanel
            {...commonNotebookProps}
            states={profile?.chinese?.wordbookStates}
            learnerGrade={profile?.profile.fields.grade}
            synthesizeSpeech={synthesizeSpeech}
            active={isNotebooks && activeTab === 'chinese'}
            actions={chineseWordbook}
            {...(openExams ? { openExams } : {})}
          />
        </Suspense>
      )}
      {mathNotebook && activeTab === 'math' && (
        <Suspense fallback={loadingFallback}>
          <LazyMathNotebookPanel
            {...commonNotebookProps}
            states={profile?.math?.notebookStates}
            active={isNotebooks && activeTab === 'math'}
            actions={mathNotebook}
          />
        </Suspense>
      )}
    </div>
  )
}
