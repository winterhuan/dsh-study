/** Student-only paper rendering and a separate print document containing no scoring guide. */
import { QRCodeSVG } from 'qrcode.react'
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { examPageRanges, type ExamAttemptView, type ExamQuestion, type ExamVersion } from '../exams/schema.ts'
import { detectExamPageLayout, examPrintGridCss } from '../exams/layout-geometry.ts'
import type { ExamTranslate } from './exams-copy.ts'
import { MathDiagramSvg } from './math-diagram-svg.tsx'
import printCss from './design-system/print.module.css'
import css from './exams.module.css'

/** Render untrusted exam Markdown and inline/display KaTeX math consistently. */
export function ExamMathText({ text, t }: { text: string; t: ExamTranslate }) {
  return <MarkdownText text={text} omitHtml labels={{ code: { copyLabel: t('copy'), copiedLabel: t('copied') }, footnotes: t('footnotes') }} pathImages={{ resolve: () => undefined }} />
}

function splitPinyinTokens(pinyin: string | undefined, count: number): string[] {
  if (!pinyin?.trim()) return Array.from({ length: count }, () => '')
  const syllables = pinyin.trim().split(/[\s'’]+/u).filter(Boolean)
  if (syllables.length === count) return syllables
  return [pinyin.trim(), ...Array.from({ length: Math.max(0, count - 1) }, () => '')]
}

function collectHostMathStyles(): string {
  const rules: string[] = []
  try {
    for (const sheet of Array.from(document.styleSheets)) {
      let cssRules: CSSRuleList | undefined
      try { cssRules = sheet.cssRules } catch { continue }
      for (const rule of Array.from(cssRules)) {
        const text = rule.cssText
        if (text.includes('.katex') || (text.startsWith('@font-face') && /katex/iu.test(text))) rules.push(text)
      }
    }
  } catch { /* ignore cross-origin or unreadable stylesheets */ }
  return rules.join('\n')
}

/** Render a question's reading/recitation passage box when it starts a passage group. */
export function QuestionPassage({ version, question, prevQuestion, t, showContinued = false, labeled = false }: {
  version: ExamVersion; question: ExamQuestion; prevQuestion?: ExamQuestion | undefined; t: ExamTranslate; showContinued?: boolean; labeled?: boolean
}) {
  const passage = question.passageId ? version.passages?.find(item => item.id === question.passageId) : undefined
  if (!passage) return null
  if (prevQuestion?.passageId === passage.id) return showContinued ? <small>{t('sheetPassageContinued')}</small> : null
  return <section className={css.passageBox} data-exam-passage={passage.id} {...(labeled ? { 'aria-label': passage.title } : {})}>
    <strong>{t('sheetPassageTitle')}：{passage.title}</strong>
    <ExamMathText text={passage.content} t={t} />
  </section>
}

function LineGrid({ count, containerClass, lineClass, dataAttr }: { count: number; containerClass: string; lineClass: string; dataAttr: Record<string, string> }) {
  return <div className={containerClass} {...dataAttr}>{Array.from({ length: count }, (_, idx) => <div key={idx} className={lineClass} />)}</div>
}

/** Render one question's student answer area (tianzi grids, recitation lines, math grids, or standard lines). */
export function QuestionAnswerArea({ question, t }: { question: ExamQuestion; t: ExamTranslate }) {
  const sheet = question.chineseSheet
  if (sheet) {
    if (sheet.style === 'recitation-lines') {
      return <LineGrid count={Math.max(2, Math.min(4, Math.ceil((sheet.gridCount ?? 10) / 10)))} containerClass={printCss.recitationLines} lineClass={printCss.recitationLine} dataAttr={{ 'data-chinese-sheet': 'recitation-lines' }} />
    }
    const count = Math.max(1, Math.min(24, sheet.gridCount ?? 4))
    const syllables = sheet.style === 'pinyin-tianzi' ? splitPinyinTokens(sheet.pinyin, count) : []
    return <div className={printCss.tianziRow} data-chinese-sheet={sheet.style}>
      {Array.from({ length: count }, (_, idx) => <div key={idx} className={printCss.tianziCell}>
        {sheet.style === 'pinyin-tianzi' && <span className={printCss.pinyinLine}>{syllables[idx] || '\u00a0'}</span>}
        <span className={printCss.tianziBox} aria-hidden="true" />
      </div>)}
    </div>
  }
  const englishSheet = question.englishSheet
  if (englishSheet) {
    const lineCount = Math.max(1, Math.min(6, englishSheet.lineCount ?? 1))
    const isFour = englishSheet.style === 'four-line'
    return <LineGrid count={lineCount} containerClass={isFour ? printCss.englishFourLines : printCss.englishLines} lineClass={isFour ? printCss.englishFourLine : printCss.englishLine} dataAttr={{ 'data-english-sheet': isFour ? 'four-line' : 'lined' }} />
  }
  if (question.subItems?.length) {
    return <div className={printCss.printMentalGrid} data-exam-subgrid="mental">
      {question.subItems.map((sub, subIndex) => <div key={sub.id} className={printCss.printMentalItem}><span>({subIndex + 1}) </span><ExamMathText text={sub.prompt} t={t} /></div>)}
    </div>
  }
  if (question.kind === 'written-calculation') return <div className={printCss.calcGrid} data-exam-answer="grid" />
  if (question.kind === 'word-problem' || question.kind === 'short-answer') return <div className={printCss.wordWorkBox} data-exam-answer="word" />
  return <div className={printCss.answerLines} data-exam-answer="lines" />
}

/** Shared page numbering aligns student A4 sheets, Phone upload pages and transcription review. */
export function ExamPaper({ version, attempt, workspaceId, t }: { version: ExamVersion; attempt?: ExamAttemptView; workspaceId?: string; t: ExamTranslate }) {
  const ranges = examPageRanges(version)
  const pageTotal = ranges.length
  return <div className={printCss.printArea}>{ranges.map((range, page) => {
    const slice = version.questions.slice(range.start, range.end)
    const layoutAttr = detectExamPageLayout(slice)
    const isMental = layoutAttr === 'mental'
    const gridClass = layoutAttr === 'mental' ? printCss.printMentalGrid : layoutAttr === 'dictation' ? printCss.printQuestionsDictation : layoutAttr === 'recitation' ? printCss.printQuestionsRecitation : printCss.printQuestions
    return <article className={printCss.printPage} key={page} data-exam-print-page>
      <header><h2>{version.title}</h2><p>{version.scopeTitle} · {version.totalPoints} {t('points')}</p><p>{t('paperName')}</p></header>
      <div className={gridClass} data-exam-layout={layoutAttr}>{slice.map((question, index) => {
        const num = range.start + index + 1
        if (isMental) {
          return <section key={question.id} className={printCss.printMentalItem} data-exam-print-question>
            <strong>{num}.</strong>
            <ExamMathText text={question.prompt} t={t} />
          </section>
        }
        return <section key={question.id} className={printCss.printQuestion} data-exam-print-question>
          <QuestionPassage version={version} question={question} prevQuestion={index > 0 ? slice[index - 1] : undefined} showContinued t={t} />
          <div><strong>{num}. </strong><ExamMathText text={question.prompt} t={t} /></div>
          {question.mathDiagram && <MathDiagramSvg diagram={question.mathDiagram} />}
          {(question.audio || question.audioPrompt) && <p>{t('listeningMarker')}</p>}
          <span>{question.maxPoints} {t('points')}</span>
          {question.options.map((option, optionIndex) => <div key={`${optionIndex}:${option}`}><span>{String.fromCharCode(65 + optionIndex)}. </span><ExamMathText text={option} t={t} /></div>)}
          <QuestionAnswerArea question={question} t={t} />
        </section>
      })}</div>
      <footer><span>{version.paperId}{attempt && <><br />{t('attemptCode')}: {attempt.code}</>}<br />{t('page')} {page + 1} / {pageTotal}</span>{attempt && <QRCodeSVG title={`${attempt.code} · ${page + 1}`} size={84} marginSize={2} value={JSON.stringify({ version: 1, kind: 'study-exam', workspaceId, title: version.title, paperId: version.paperId, versionId: attempt.versionId, versionNumber: attempt.versionNumber, attemptId: attempt.id, code: attempt.code, pageNumber: page + 1, pageCount: attempt.expectedPageCount })} />}</footer>
    </article>
  })}</div>
}

/** Print only the provided student sheets with offline KaTeX styles; report overflowing questions before opening the dialog. */
export async function printExam(node: HTMLElement, t: ExamTranslate): Promise<void> {
  for (const question of node.querySelectorAll<HTMLElement>('[data-exam-print-question]')) if (question.scrollHeight > question.clientHeight + 2) throw new Error(t('printLong'))
  const frame = document.createElement('iframe')
  frame.title = t('studentPaper'); frame.hidden = true
  document.body.append(frame)
  try {
    const doc = frame.contentDocument!, target = frame.contentWindow!
    const style = doc.createElement('style')
    const katexCss = collectHostMathStyles()
    style.textContent = katexCss + '\n@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;color:black;background:white;font:13px/1.6 sans-serif}h2,p{margin:0}article{width:190mm;height:277mm;padding:8mm;display:grid;grid-template-rows:auto 1fr auto;gap:6mm;break-after:page}article:last-child{break-after:auto}header{text-align:center}' + examPrintGridCss() + 'section{display:flex;flex-direction:column;gap:2.5mm;border-top:1px solid #bbb;padding-top:2.5mm;white-space:pre-wrap}[data-exam-layout="mental"] section{border-top:none;border-bottom:1px dashed #bbb;padding:2mm 1mm 3mm}[data-chinese-sheet="tianzi"],[data-chinese-sheet="pinyin-tianzi"]{display:flex;flex-wrap:wrap;gap:2mm;padding-top:1mm}[data-chinese-sheet="tianzi"]>div,[data-chinese-sheet="pinyin-tianzi"]>div{display:flex;flex-direction:column;align-items:center;gap:1mm}[data-chinese-sheet="pinyin-tianzi"]>div>span:first-child{min-width:13mm;height:5.5mm;font-size:11px;line-height:5.5mm;text-align:center;border-top:1px solid #aaa;border-bottom:1px solid #aaa}[data-chinese-sheet="tianzi"]>div>span:last-child,[data-chinese-sheet="pinyin-tianzi"]>div>span:last-child{width:13mm;height:13mm;border:1.2px solid #333;position:relative;display:block}[data-chinese-sheet="tianzi"]>div>span:last-child::before,[data-chinese-sheet="pinyin-tianzi"]>div>span:last-child::before{content:"";position:absolute;left:0;right:0;top:50%;border-top:1px dashed #999}[data-chinese-sheet="tianzi"]>div>span:last-child::after,[data-chinese-sheet="pinyin-tianzi"]>div>span:last-child::after{content:"";position:absolute;top:0;bottom:0;left:50%;border-left:1px dashed #999}[data-chinese-sheet="recitation-lines"]{flex:1;display:grid;gap:6mm;align-content:start;padding-top:2mm}[data-chinese-sheet="recitation-lines"]>div{height:9mm;border-bottom:1px solid #888}[data-english-sheet="four-line"]{flex:1;display:grid;gap:5mm;align-content:start;padding-top:2mm}[data-english-sheet="four-line"]>div{height:12mm;border-top:1px solid #555;border-bottom:1px solid #555;position:relative}[data-english-sheet="four-line"]>div::before{content:"";position:absolute;left:0;right:0;top:33.33%;border-top:1px dashed #888}[data-english-sheet="four-line"]>div::after{content:"";position:absolute;left:0;right:0;top:66.66%;border-top:1px solid #b45309}[data-english-sheet="lined"]{flex:1;display:grid;gap:6mm;align-content:start;padding-top:2mm}[data-english-sheet="lined"]>div{height:9mm;border-bottom:1px solid #666}[data-exam-answer="lines"]{flex:1;min-height:18mm;border-bottom:1px solid #bbb}[data-exam-answer="grid"]{flex:1;min-height:28mm;border:1px dashed #999;background-image:linear-gradient(to right,#ddd 1px,transparent 1px),linear-gradient(to bottom,#ddd 1px,transparent 1px);background-size:6mm 6mm}[data-exam-answer="word"]{flex:1;min-height:36mm;border:1px solid #bbb;border-radius:2mm}[data-exam-passage]{padding:2.5mm 3mm;border-left:1.5px solid #444;background:#f7f7f7;margin-bottom:2mm}footer{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10px;overflow-wrap:anywhere}strong{font-weight:500}'
    doc.head.append(style)
    for (const page of node.querySelectorAll('[data-exam-print-page]')) doc.body.append(doc.importNode(page, true))
    await doc.fonts.ready
    target.focus(); target.print()
  } finally { frame.remove() }
}
