import { useEffect, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { StudentSessionId, SchoolCommand, SchoolPage, SchoolPaper, SchoolQuestion, SchoolReply } from '../types.ts'
import type { ExamActions } from './exams-view.tsx'
import type { ExamTranslate } from './exams-copy.ts'
import { readFileAsBase64 } from './client-utils.tsx'
import css from './exams.module.css'

export function SchoolPaperManager({ sessionId, actions, t, run, busy, openVersion }: { openVersion?: (id: string) => Promise<void>; sessionId: StudentSessionId; actions: ExamActions; t: ExamTranslate; run(action: () => Promise<unknown>): Promise<boolean>; busy: boolean }) {
  const [papers, setPapers] = useState<SchoolPaper[]>([]), [paper, setPaper] = useState<SchoolPaper>(), [pageId, setPageId] = useState('')
  const [page, setPage] = useState<SchoolPage>(), [image, setImage] = useState(''), [questions, setQuestions] = useState<SchoolQuestion[]>([])
  const [title, setTitle] = useState(''), [subject, setSubject] = useState<'math' | 'chinese' | 'english'>('math'), [date, setDate] = useState(''), [files, setFiles] = useState<File[]>([])
  const api = actions.schoolPapers
  useEffect(() => { if (api) void api(sessionId, { action: 'list' }).then(reply => setPapers(reply.papers ?? [])).catch(() => {}) }, [api, sessionId])
  if (!api) return null
  const loadPage = async (target: SchoolPaper, id: string) => {
    const [result, photo] = await Promise.all([api(sessionId, { action: 'page', id: target.batch.id, pageId: id }),
      api(sessionId, { action: 'image', id: target.batch.id, pageId: id }).then(reply => reply.image, () => undefined)])
    setPaper(target); setPageId(id); setPage(result.page); setQuestions(result.page?.questions ?? []); setImage(photo ? `data:${photo.mediaType};base64,${photo.data}` : '')
  }
  const updatePaper = (next?: SchoolPaper) => { if (!next) return; setPaper(next); setPapers(old => old.map(item => item.batch.id === next.batch.id ? next : item)) }
  const importPaper = () => run(async () => {
    if (!files.length || !title.trim()) throw new Error(t('failed'))
    const id = crypto.randomUUID(), pageIds = files.map(() => crypto.randomUUID())
    const created = await api(sessionId, { action: 'create', id, title: title.trim(), date, subject, pageIds })
    let current = created.paper!
    for (const [index, file] of files.entries()) {
      const reply = await api(sessionId, { action: 'upload', id, pageId: pageIds[index]!, data: await readFileAsBase64(file) })
      current = reply.paper ?? current
    }
    setPapers(old => [current, ...old.filter(item => item.batch.id !== id)]); setTitle(''); setFiles([]); await loadPage(current, pageIds[0]!)
  })
  const mutatePage = (command: SchoolCommand) => run(async () => {
    if (!paper) return
    const reply: SchoolReply = await api(sessionId, command)
    if (reply.page) { setPage(reply.page); setQuestions(reply.page.questions); updatePaper(reply.paper) }
  })
  const labels = { unknown: 'schoolUnknown', wrong: 'schoolWrong', partial: 'schoolPartial', correct: 'schoolCorrect', blank: 'schoolBlank' } as const
  const subjectLabel = (value: string) => t(value as 'math' | 'chinese' | 'english')
  return <section className={css.stack}>
    <div className={css.section}><h2>{t('schoolImport')}</h2><div className={css.fields}>
      <label>{t('schoolTitle')}<input value={title} onChange={event => setTitle(event.target.value)} /></label>
      <label>{t('schoolSubject')}<select value={subject} onChange={event => setSubject(event.target.value as typeof subject)}><option value="math">{t('math')}</option><option value="chinese">{t('chinese')}</option><option value="english">{t('english')}</option></select></label>
      <label>{t('schoolDate')}<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
      <label>{t('schoolChoosePages')}<input type="file" accept="image/*" multiple onChange={event => setFiles(Array.from(event.target.files ?? []))} /></label>
    </div><div className={css.actions}><Button size="sm" variant="primary" disabled={busy || !files.length || !title.trim()} onClick={() => void importPaper()}>{t('schoolStartImport')}</Button></div></div>
    {papers.length > 0 && <div><h2>{t('schoolPapers')}</h2>{papers.map(item => <article className={css.row} key={item.batch.id}><div><strong>{item.batch.title}</strong><small>{subjectLabel(item.batch.subject)} · {item.pageIds.length} {t('schoolPage')}</small></div>{openVersion && item.reviewed.length===item.pageIds.length && <Button size="sm" variant="outline" disabled={busy} onClick={()=>void run(async()=>{
          const reply=await api(sessionId,{action:'practice',id:item.batch.id})
          if(!reply.versionId) throw new Error(t('failed'))
          await openVersion(reply.versionId)
        })}>{t('schoolPractice')}</Button>}{item.pageIds.map((id, index) => <Button key={id} size="sm" variant="ghost" disabled={busy || !item.batch.pages.some(value => value.id === id)} onClick={() => void run(() => loadPage(item, id))}>{t('schoolPage')} {index + 1}</Button>)}</article>)}</div>}
    {paper && page && <div className={css.section}><h2>{paper.batch.title} · {t('schoolPage')} {paper.pageIds.indexOf(pageId) + 1}</h2>
      {image ? <img className={css.sourceImage} src={image} alt={paper.batch.title} /> : <p role="status">{t('schoolImageUnavailable')}</p>}
      <div className={css.actions}><Button size="sm" variant="outline" disabled={busy || !image || page.reviewed} onClick={() => void mutatePage({ action: 'transcribe', id: paper.batch.id, pageId, revision: page.revision })}>{t('schoolRecognize')}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => setQuestions(rows => [...rows, { id: crypto.randomUUID(), number: String(rows.length + 1), stem: '', answer: '', reference: '', regions: [{ pageId, x: 0, y: 0, width: 1, height: 1 }], judgment: 'unknown' }])}>{t('schoolAddQuestion')}</Button><Button size="sm" variant="primary" disabled={busy || !questions.length || questions.some(question => question.judgment === 'unknown' || !question.stem.trim())} onClick={() => void mutatePage({ action: 'review', id: paper.batch.id, pageId, revision: page.revision, operationId: crypto.randomUUID(), questions })}>{t('schoolSave')}</Button></div>
      {questions.length ? questions.map((question, index) => <article className={css.question} key={question.id}><strong>{question.number || index + 1}</strong>
        <label>{t('question')}<textarea value={question.stem} onChange={event => setQuestions(rows => rows.map(row => row.id === question.id ? { ...row, stem: event.target.value } : row))} /></label>
        <div className={css.fields}><label>{t('response')}<textarea value={question.answer} onChange={event => setQuestions(rows => rows.map(row => row.id === question.id ? { ...row, answer: event.target.value } : row))} /></label><label>{t('answer')}<textarea value={question.reference} onChange={event => setQuestions(rows => rows.map(row => row.id === question.id ? { ...row, reference: event.target.value } : row))} /></label></div>
        <label>{t('schoolJudgment')}<select value={question.judgment} onChange={event => setQuestions(rows => rows.map(row => row.id === question.id ? { ...row, judgment: event.target.value as SchoolQuestion['judgment'] } : row))}>{Object.entries(labels).map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}</select></label>
      </article>) : <p>{t('schoolNoQuestions')}</p>}
    </div>}
  </section>
}
