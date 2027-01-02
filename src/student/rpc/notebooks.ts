/** Subject notebooks (English vocabulary, Chinese wordbook, Math notebook), cadence, and extracurricular reading RPC handlers. */
import type { Context } from '@deepseek-ai/cordis'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { currentSource } from '../notebooks/sources.ts'
import { cadenceCommandSchema, type CadenceCheckIn, type CadenceCommand, type EnglishTouch, type ReadingEntry } from '../cadence/schema.ts'
import { readingCommandSchema, type ReadingCommand, type ReadingGenre, type ReadingReply } from '../reading/schema.ts'
import { recommendBooksForGrade } from '../reading/catalog.ts'
import { parseImportedReadingFile } from '../reading/parse.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import { extractVocabularyFromMarkdown, type ExtractedVocabularyCandidate } from '../vocabulary/extract.ts'
import { normalizeVocabularyTerm, vocabularyCommandSchema, type VocabularyCommand, type VocabularyReply } from '../vocabulary/schema.ts'
import { extractChineseWordsFromMarkdown, type ExtractedChineseWordCandidate } from '../chinese-wordbook/extract.ts'
import { chineseWordCommandSchema, normalizeChineseTerm, type ChineseWordCommand, type ChineseWordReply } from '../chinese-wordbook/schema.ts'
import { extractMathNotebookFromConcepts, extractMathNotebookFromMarkdown, type ExtractedMathNotebookCandidate } from '../math-notebook/extract.ts'
import { mathNotebookCommandSchema, normalizeMathNotebookTitle, type MathNotebookCommand, type MathNotebookReply } from '../math-notebook/schema.ts'
import type { StudentSessionId } from '../types.ts'
import { badRequest, isCurrentBook, type StudentRpcContext } from './context.ts'

async function runNotebookCommand<Cand, Reply>(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  command: {
    action: string
    bookId?: string | undefined
    lessonId?: string | undefined
    source?: { bookId: string; lessonId: string; pageId: string; contentSha256: string; indexSha256?: string | undefined; sentence?: string | undefined; excerpt?: string | undefined } | undefined
    items?: Array<{ source: { bookId: string; lessonId: string; pageId: string; contentSha256: string; indexSha256?: string | undefined; sentence?: string | undefined; excerpt?: string | undefined } }> | undefined
  },
  signal: AbortSignal,
  spec: {
    subject: 'english' | 'chinese' | 'math'
    bookMissingMessage: string
    quoteErrorMessage: string
    extractFromPage: (markdown: string, ref: { bookId: string; lessonId: string; pageId: string; contentSha256: string; indexSha256: string }) => Cand[]
    extractExtra?: (book: KnowledgeBook, lessonId?: string) => Cand[]
    candidateKey: (candidate: Cand) => string
    savedKeys: (store: ReturnType<NonNullable<Context['studentRecords']>['current']>, owner: string) => Set<string>
    listEntries: (store: ReturnType<NonNullable<Context['studentRecords']>['current']>, owner: string) => Reply
    runMutation: (store: ReturnType<NonNullable<Context['studentRecords']>['ensure']>, owner: string, now: number) => Reply
  },
): Promise<Reply> {
  const agent = await rpc.textbookAgent(sessionId, signal)
  const records = rpc.ctx.get('studentRecords')!, workspace = agent.session.header.cwd!
  if (command.action === 'extract') {
    const catalog = await rpc.knowledge(sessionId, { kind: 'catalog' }, signal)
    const book = catalog.kind === 'catalog' ? catalog.books.find(item => item.book.id === command.bookId) : undefined
    if (!isCurrentBook(book, spec.subject)) throw badRequest(spec.bookMissingMessage)
    const lessons = book.index.lessons.filter(lesson => !command.lessonId || lesson.id === command.lessonId)
    if (!lessons.length) throw badRequest('课文不存在')
    const candidates = new Map<string, Cand>()
    const pushCandidate = (candidate: Cand) => {
      const key = spec.candidateKey(candidate)
      if (!candidates.has(key) && candidates.size < 100) candidates.set(key, candidate)
    }
    let confirmed = false
    for (const lesson of lessons) for (const pageId of lesson.pageIds) {
      const page = book.pages.find(item => item.id === pageId)
      if (!page || page.status !== 'confirmed' || !page.hasContent || !page.contentSha256) continue
      confirmed = true
      const reply = await rpc.knowledge(sessionId, { kind: 'page', bookId: book.book.id, pageId, revision: page.revision }, signal)
      if (reply.kind === 'page') for (const c of spec.extractFromPage(reply.markdown, { bookId: book.book.id, lessonId: lesson.id, pageId, contentSha256: page.contentSha256, indexSha256: book.index.review.candidateSha256 })) pushCandidate(c)
    }
    if (spec.extractExtra) for (const c of spec.extractExtra(book, command.lessonId)) { confirmed = true; pushCandidate(c) }
    if (!confirmed) throw badRequest('请先校对课文页面')
    return rpc.wire(await records.run(workspace, async () => {
      signal.throwIfAborted()
      const store = records.current(workspace), saved = spec.savedKeys(store, JSON.stringify(store.courseOwner()))
      return { candidates: [...candidates.values()].map(candidate => ({ ...candidate, alreadySaved: saved.has(spec.candidateKey(candidate)) })) } as Reply
    }))
  }
  if (command.action === 'add-batch' || command.action === 'add') {
    const catalog = await rpc.readCatalog(sessionId, signal, '请先刷新教材目录'), pageCache = new Map<string, string>()
    const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/gu, ' ').trim()
    const sources = command.action === 'add-batch' ? (command.items ?? []).map(item => item.source) : command.source ? [command.source] : []
    for (const src of sources) {
      const page = currentSource(catalog.books, spec.subject, src)?.page
      if (!page) throw badRequest('条目来源已变化，请刷新课页后重试')
      const quoteText = src.sentence ?? src.excerpt
      if (quoteText) {
        const cacheKey = `${src.bookId}:${src.pageId}:${page.revision}`
        let body = pageCache.get(cacheKey)
        if (body === undefined) {
          const reply = await rpc.knowledge(sessionId, { kind: 'page', bookId: src.bookId, pageId: src.pageId, revision: page.revision }, signal)
          body = reply.kind === 'page' ? reply.markdown : ''
          pageCache.set(cacheKey, body)
        }
        if (!normalize(body).includes(normalize(quoteText))) throw badRequest(spec.quoteErrorMessage)
      }
    }
  }
  return rpc.wire(await records.run(workspace, async () => {
    signal.throwIfAborted()
    const current = records.current(workspace), owner = JSON.stringify(current.courseOwner())
    return command.action === 'list' ? spec.listEntries(current, owner) : spec.runMutation(records.ensure({ agent, signal }), owner, Date.now())
  }))
}

export async function handleVocabulary(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: VocabularyCommand,
  signal: AbortSignal,
): Promise<VocabularyReply> {
  const command = vocabularyCommandSchema.parse(request)
  return runNotebookCommand<ExtractedVocabularyCandidate, VocabularyReply>(rpc, sessionId, command, signal, {
    subject: 'english',
    bookMissingMessage: '请先启用英语课本并发布已校对目录',
    quoteErrorMessage: '生词所在句子必须来自当前课页',
    extractFromPage: extractVocabularyFromMarkdown,
    candidateKey: c => normalizeVocabularyTerm(c.term),
    savedKeys: (store, owner) => new Set(store.vocabulary.list(owner).map(e => e.normalized)),
    listEntries: (store, owner) => ({ entries: store.vocabulary.list(owner, command.action === 'list' ? command.bookId : undefined, command.action === 'list' ? command.lessonId : undefined) }),
    runMutation: (store, owner, now) => store.vocabulary.command(owner, command, now),
  })
}

export async function handleChineseWordbook(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: ChineseWordCommand,
  signal: AbortSignal,
): Promise<ChineseWordReply> {
  const command = chineseWordCommandSchema.parse(request)
  return runNotebookCommand<ExtractedChineseWordCandidate, ChineseWordReply>(rpc, sessionId, command, signal, {
    subject: 'chinese',
    bookMissingMessage: '请先启用语文课本并发布已校对目录',
    quoteErrorMessage: '字词所在句子必须来自当前课页',
    extractFromPage: extractChineseWordsFromMarkdown,
    candidateKey: c => `${c.category}:${normalizeChineseTerm(c.term)}`,
    savedKeys: (store, owner) => new Set(store.chineseWordbook.list(owner).map(e => `${e.category}:${e.normalized}`)),
    listEntries: (store, owner) => ({ entries: store.chineseWordbook.list(owner, command.action === 'list' ? command.bookId : undefined, command.action === 'list' ? command.lessonId : undefined, command.action === 'list' ? command.category : undefined) }),
    runMutation: (store, owner, now) => store.chineseWordbook.command(owner, command, now),
  })
}

export async function handleMathNotebook(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: MathNotebookCommand,
  signal: AbortSignal,
): Promise<MathNotebookReply> {
  const command = mathNotebookCommandSchema.parse(request)
  return runNotebookCommand<ExtractedMathNotebookCandidate, MathNotebookReply>(rpc, sessionId, command, signal, {
    subject: 'math',
    bookMissingMessage: '请先启用数学课本并发布已校对目录',
    quoteErrorMessage: '条目摘录必须来自当前课页',
    extractFromPage: extractMathNotebookFromMarkdown,
    extractExtra: extractMathNotebookFromConcepts,
    candidateKey: c => `${c.category}:${normalizeMathNotebookTitle(c.title)}`,
    savedKeys: (store, owner) => new Set(store.mathNotebook.list(owner).map(e => `${e.category}:${e.normalized}`)),
    listEntries: (store, owner) => ({ entries: store.mathNotebook.list(owner, command.action === 'list' ? command.bookId : undefined, command.action === 'list' ? command.lessonId : undefined, command.action === 'list' ? command.category : undefined) }),
    runMutation: (store, owner, now) => store.mathNotebook.command(owner, command, now),
  })
}

export async function handleCadence(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  command: CadenceCommand,
  signal: AbortSignal,
): Promise<{ checkIn?: CadenceCheckIn; englishTouch?: EnglishTouch; reading?: ReadingEntry; removed?: boolean }> {
  const input = cadenceCommandSchema.parse(command)
  return rpc.withRecords(sessionId, signal, ({ store, ownerKey }) => {
    if (input.action === 'complete-item') return { checkIn: store.cadence.setItemDone(ownerKey, input.period, input.windowKey, input.itemKind, input.itemKey, input.done) }
    if (input.action === 'english-touch') return { englishTouch: store.cadence.recordEnglishTouch(ownerKey, { date: input.date, kind: input.kind, ...(input.note ? { note: input.note } : {}) }) }
    if (input.action === 'log-reading') {
      const contentChars = input.content ? (input.content.match(/[\p{Script=Han}]/gu)?.length ?? input.content.replace(/\s+/gu, '').length) : 0
      const chars = input.chars ?? (contentChars > 0 ? contentChars : (input.pages ?? 0) * 250)
      return {
        reading: store.cadence.logReading(ownerKey, {
          date: input.date, title: input.title, category: input.category, chars, pages: input.pages ?? 0,
          ...(input.sourceKey ? { sourceKey: input.sourceKey } : {}), ...(input.content ? { content: input.content } : {}), note: input.note ?? '',
        }),
      }
    }
    return { removed: store.cadence.removeReading(ownerKey, input.id) }
  })
}

export async function handleReading(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  command: ReadingCommand,
  signal: AbortSignal,
): Promise<ReadingReply> {
  const input = readingCommandSchema.parse(command)
  const genreToCategory = (genre: ReadingGenre): ReadingEntry['category'] =>
    genre === 'science' ? 'science' : genre === 'poem' ? 'poem' : genre === 'story' || genre === 'fable' ? 'story' : 'book'

  return rpc.withRecords(sessionId, signal, async ({ store, ownerKey }) => {
    const recommendations = recommendBooksForGrade(store.learningProfile.read(ownerKey).fields.grade), now = Date.now()
    const reply = (extra: Partial<ReadingReply> = {}): ReadingReply => ({
      books: store.reading.listBooks(ownerKey),
      passages: store.reading.listPassages(ownerKey),
      recommendations,
      ...extra,
    })

    if (input.action === 'list') return reply()
    if (input.action === 'add-book') return store.reading.transaction(() => {
      const updatedBook = store.reading.addBook(ownerKey, {
        title: input.title, genre: input.genre, totalPages: input.totalPages, now,
        ...(input.author ? { author: input.author } : {}), ...(input.currentPage !== undefined ? { currentPage: input.currentPage } : {}),
        ...(input.catalogId ? { catalogId: input.catalogId } : {}), ...(input.note ? { note: input.note } : {}),
      })
      return reply({ updatedBook })
    })
    if (input.action === 'update-book-progress') return store.reading.transaction(() => {
      const { book, deltaPages } = store.reading.updateBookProgress(ownerKey, input.id, input.currentPage, input.note, now)
      if (deltaPages > 0) {
        store.cadence.logReading(ownerKey, {
          date: input.date, title: `${book.title}（P.${book.currentPage}/${book.totalPages}）`, category: genreToCategory(book.genre),
          chars: deltaPages * book.charsPerPage, pages: deltaPages, sourceKey: `rbook:${book.id}:${input.date}:${book.currentPage}`, note: input.note ?? '', at: now,
        })
      }
      return reply({ updatedBook: book })
    })
    if (input.action === 'remove-book') { store.reading.removeBook(ownerKey, input.id); return reply() }
    if (input.action === 'import-passages') return store.reading.transaction(() => {
      const parsed = input.files.flatMap(file => parseImportedReadingFile(file.filename, file.content))
      if (!parsed.length) throw new RemoteError('gateway/bad-request', '没有识别到可导入的正文内容', {})
      return reply({ importedCount: store.reading.importPassages(ownerKey, input.genre, parsed, now).length })
    })
    if (input.action === 'mark-passage-read') return store.reading.transaction(() => {
      const passage = store.reading.markPassageRead(ownerKey, input.id, now)
      store.cadence.logReading(ownerKey, {
        date: input.date, title: passage.title, category: genreToCategory(passage.genre), chars: passage.chars,
        pages: Math.max(1, Math.round(passage.chars / 250)), sourceKey: `rpas:${passage.id}`, note: passage.sourceLabel, at: now,
      })
      return reply({ updatedPassage: passage })
    })
    if (input.action === 'capture-word') {
      const catalog = await rpc.knowledge(sessionId, { kind: 'catalog' }, signal)
      const zhBook = catalog.kind === 'catalog' ? catalog.books.find(b => isCurrentBook(b, 'chinese')) : undefined
      const firstLesson = zhBook?.index.lessons.find(l => !l.supplemental && l.pageIds.length > 0)
      const firstPage = firstLesson && zhBook?.pages.find(p => firstLesson.pageIds.includes(p.id) && p.status === 'confirmed' && p.contentSha256)
      if (!zhBook || !firstLesson || !firstPage?.contentSha256) throw badRequest('请先启用至少一本已校对的语文课本，才能把好词收进语文字词本')
      store.chineseWordbook.command(ownerKey, {
        action: 'add', requestId: `rcap_${now}`, term: input.term, category: input.category,
        note: input.passageTitle ? `课外阅读 · 《${input.passageTitle}》` : '课外阅读积累',
        source: { bookId: zhBook.book.id, lessonId: firstLesson.id, pageId: firstPage.id, indexSha256: zhBook.index.review.candidateSha256, contentSha256: firstPage.contentSha256 },
      }, now)
      return reply()
    }
    store.reading.removePassage(ownerKey, input.id)
    return reply()
  })
}
