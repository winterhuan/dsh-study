/** The existing sidebar owns the album; all awards come from the host's source-backed ledger. */
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { REWARD_THEME_ITEM_IDS, type RewardCommand, type RewardKind, type RewardReceipt, type RewardResult, type RewardTheme, type RewardView } from '../rewards/schema.ts'
import type { LearningEvidence } from '../profile/schema.ts'
import type { TtsReply, TtsRequest } from '../tts/config.ts'
import type { Translate } from './locales.ts'
import { rewardArt } from './reward-art.ts'
import type { DioramaItemId } from './scene3d/diorama-models.ts'
import type { CompanionCharacter } from './companion/avatar-renderer.ts'
import { readCompanionPrefs, subscribeCompanionBus } from './companion/companion-bus.ts'
import css from './rewards.module.css'
import wb from './workbench.module.css'

const LazyRewardDiorama = lazy(() => import('./reward-diorama.tsx').then(mod => ({ default: mod.RewardDiorama })))

function companionForTheme(theme: RewardTheme): CompanionCharacter {
  if (theme === 'ocean') return 'otter'
  if (theme === 'forest') return 'fox'
  return 'astronaut'
}

const themes = {
  ocean: { name: 'rwOcean', line: 'rwOceanLine', cards: [['shell', 'rwShell', 'rwShellFact'], ['otter', 'rwOtter', 'rwOtterFact'], ['turtle', 'rwTurtle', 'rwTurtleFact'], ['whale', 'rwWhale', 'rwWhaleFact']] },
  forest: { name: 'rwForest', line: 'rwForestLine', cards: [['sprout', 'rwSprout', 'rwSproutFact'], ['fox', 'rwFox', 'rwFoxFact'], ['turtle', 'rwPond', 'rwPondFact'], ['sprout', 'rwNewSprout', 'rwNewSproutFact']] },
  space: { name: 'rwSpace', line: 'rwSpaceLine', cards: [['planet', 'rwPlanet', 'rwPlanetFact'], ['rocket', 'rwRocket', 'rwRocketFact'], ['planet', 'rwSaturn', 'rwSaturnFact'], ['rocket', 'rwProbe', 'rwProbeFact']] },
} as const
const kindCopy = { try: ['rwTry', 'rwTryDetail'], progress: ['rwProgress', 'rwProgressDetail'], remember: ['rwRemember', 'rwRememberDetail'] } as const
function Art({ theme, character = '', scene = true }: { theme: RewardTheme; character?: Parameters<typeof rewardArt>[1]; scene?: boolean }) {
  return <img className={css.art} src={'data:image/svg+xml,' + encodeURIComponent(rewardArt(theme, character, scene))} alt="" aria-hidden="true" />
}
function Marks({ count, t }: { count: number; t: Translate }) {
  return <div className={css.marks} role="img" aria-label={t('rwStep').replace('{n}', String(count))}>{[0, 1, 2, 3, 4].map(index => <span key={index} className={css.mark + (index < count ? ' ' + css.filled : '')} />)}</div>
}
/** Compact entry preserves the three learning paths below it. */
export function RewardEntry({ data, open, t }: { data: RewardView; open(): void; t: Translate }) {
  const theme = data.settings.theme
  return <button className={css.entry} onClick={open} aria-label={t('rwTitle')}>
    <span><small>{t('rwTitle')}</small><strong>{t(theme ? themes[theme].name : 'rwChoose')}</strong><small>{t(!theme ? 'rwWelcome' : data.count >= 15 ? 'rwComplete' : 'rwNext').replace('{n}', String(5 - data.count % 5))}</small>
      {data.pendingTotal > 0 && <small className={css.entryBadge}>{t('rwPending').replace('{n}', String(data.pendingTotal))}</small>}
    </span><Art theme={theme ?? 'ocean'} scene={false} />
  </button>
}
type View = 'album' | 'themes' | 'guide' | 'card' | 'answer' | 'celebration' | 'family'
/** Drafts survive navigation; failed mutations retain the reviewed answer and request identity. */
export function LearningRewards({ entry = 0, data, available, command, evidence, home, refresh, page, setPage, notify, t, visible = true, synthesizeSpeech, onLaunchSubject }: {
  entry?: number; data: RewardView | undefined; available: boolean; command(input: RewardCommand): Promise<RewardResult>
  evidence(id: string): void; home(): void; refresh(): void; page: number; setPage(value: number): void
  notify(message: string, success: boolean): void; t: Translate
  visible?: boolean; synthesizeSpeech?: (request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>
  onLaunchSubject?: (subject: 'math' | 'chinese' | 'english') => void
}) {
  const [navigation, setNavigation] = useState<{ entry: number; view: View }>({ entry, view: 'album' }), [tab, setTab] = useState<'collection' | 'memories'>('collection')
  const [cardIndex, setCardIndex] = useState(0), [answer, setAnswer] = useState<LearningEvidence | undefined>(undefined)
  const [receipt, setReceipt] = useState<RewardReceipt | undefined>(undefined), [busy, setBusy] = useState(false), lock = useRef(false)
  const [draft, setDraft] = useState<{ title: string; revision: number } | undefined>(undefined)
  const [dioramaCelebrating, setDioramaCelebrating] = useState(false)
  const companionPrefs = useSyncExternalStore(subscribeCompanionBus, readCompanionPrefs)
  useEffect(() => {
    if (!dioramaCelebrating) return
    const timer = window.setTimeout(() => setDioramaCelebrating(false), 3200)
    return () => window.clearTimeout(timer)
  }, [dioramaCelebrating])
  if (!data) return <div className={wb.loading} aria-busy="true" aria-label={t('rwTitle')}><span /></div>
  const settings = data.settings, theme = settings.theme ?? 'ocean', cards = themes[theme].cards
  const current = Math.min(3, Math.floor(data.count / 5)), steps = data.count >= 15 ? 5 : data.count % 5
  const activeView = !settings.theme ? 'themes' : navigation.entry === entry ? navigation.view : 'album'
  const conflict = draft && draft.revision !== settings.revision
  const unlockedIds = REWARD_THEME_ITEM_IDS[theme].slice(0, current + 1) as readonly DioramaItemId[]
  const savedPlacements = settings.diorama?.[theme] ?? {}
  const itemMeta: Record<DioramaItemId, { name: string; fact: string }> = {
    shell: { name: t('rwShell'), fact: t('rwShellFact') },
    otter: { name: t('rwOtter'), fact: t('rwOtterFact') },
    turtle: { name: t('rwTurtle'), fact: t('rwTurtleFact') },
    whale: { name: t('rwWhale'), fact: t('rwWhaleFact') },
    sprout: { name: t('rwSprout'), fact: t('rwSproutFact') },
    fox: { name: t('rwFox'), fact: t('rwFoxFact') },
    pond: { name: t('rwPond'), fact: t('rwPondFact') },
    newSprout: { name: t('rwNewSprout'), fact: t('rwNewSproutFact') },
    planet: { name: t('rwPlanet'), fact: t('rwPlanetFact') },
    rocket: { name: t('rwRocket'), fact: t('rwRocketFact') },
    saturn: { name: t('rwSaturn'), fact: t('rwSaturnFact') },
    probe: { name: t('rwProbe'), fact: t('rwProbeFact') },
  }
  const companionCharacter = companionPrefs.character ?? companionForTheme(theme)
  const hasRemember = data.receipts.some(row => row.kind === 'remember')
  async function run(input: RewardCommand, success: (result: RewardResult) => void): Promise<boolean> {
    if (lock.current || !available) return false
    lock.current = true; setBusy(true)
    try { const result = await command(input); success(result); refresh(); return true }
    catch (error) { notify(error instanceof Error ? error.message : t('rwFailed'), false); refresh(); return false }
    finally { lock.current = false; setBusy(false) }
  }
  const chooseView = (next: View) => { setNavigation({ entry, view: next }) }
  function encouragement(kind: RewardKind) { return <><h2>{t(kindCopy[kind][0])}</h2><p>{t(kindCopy[kind][1])}</p></> }
  return <div className={wb.stack + ' ' + css.panel}>
    <div className={wb.between}><h2>{t('rwTitle')}</h2>{activeView !== 'album' && settings.theme && <Button variant="ghost" size="sm" onClick={() => chooseView('album')}>{t('wbBack')}</Button>}</div>
    {activeView === 'themes' && <>
      <p>{t('rwChoose')}</p>
      {(Object.keys(themes) as RewardTheme[]).map(id => <button className={css.theme} key={id} aria-pressed={settings.theme === id} disabled={busy || !available} onClick={() => void run({ action: 'theme', revision: settings.revision, theme: id }, () => { chooseView('album'); notify(t('rwSaved'), true) })}>
        <Art theme={id} /><span><strong>{t(themes[id].name)}</strong><small>{t(themes[id].line)}</small></span>
      </button>)}
      <p className={wb.muted}>{t(settings.theme ? 'rwKeep' : 'rwOld')}</p>
    </>}
    {activeView === 'album' && <>
      <div className={wb.between}><h3>{t(themes[theme].name)}</h3><Button variant="ghost" size="sm" onClick={() => chooseView('themes')}>{t('rwSwitch')}</Button></div>
      <Suspense fallback={<div className={css.scene}><Art theme={theme} /></div>}>
        <LazyRewardDiorama
          theme={theme}
          unlockedIds={unlockedIds}
          hasRemember={hasRemember}
          placements={savedPlacements}
          companionCharacter={companionCharacter}
          celebrating={dioramaCelebrating}
          visible={visible}
          available={available}
          busy={busy}
          revision={settings.revision}
          showItemPicker={false}
          agreement={settings.agreement}
          agreementProgress={data.agreementProgress}
          onOpenAgreement={() => chooseView('family')}
          {...(onLaunchSubject ? { onLaunchSubject } : {})}
          onSavePlacements={async next => {
            const saved = await run({ action: 'diorama', revision: settings.revision, theme, placements: next }, () => notify(t('dioramaSaved'), true))
            if (!saved) throw new Error(t('rwFailed'))
          }}
          {...(synthesizeSpeech ? { synthesizeSpeech } : {})}
          itemMeta={itemMeta}
          t={t}
        />
      </Suspense>
      <section><h3>{data.count >= 15 ? t('rwComplete') : t('rwNext').replace('{n}', String(5 - steps))}</h3><Marks count={steps} t={t} /><small>{t(data.count >= 15 ? 'rwAll' : 'rwRest')}</small></section>
      {data.pendingTotal > 0 && <section className={wb.section}><h3>{t('rwPending').replace('{n}', String(data.pendingTotal))}</h3>{data.pending.map(row => <Button key={row.id} variant="outline" className={wb.choice} onClick={() => { setAnswer(row); chooseView('answer') }}><strong>{row.question}</strong><small>{t('rwReview')}</small></Button>)}</section>}
      <SegmentedControl id="reward-tabs" label={t('rwTitle')} value={tab} onChange={setTab} options={[{ value: 'collection', label: t('rwCollection') }, { value: 'memories', label: t('rwMemories') }]} />
      {tab === 'collection' ? <div className={css.grid}>{cards.map((card, index) => <button key={card[1]} className={css.tile + (index > current ? ' ' + css.locked : '')} onClick={() => { setCardIndex(index); chooseView('card') }}>
        <Art theme={theme} character={card[0]} scene={false} /><strong>{t(card[1])}</strong><small>{t(index === 0 ? 'rwSouvenir' : index <= current ? 'rwUnlocked' : 'rwLocked').replace('{n}', String(index * 5 - data.count))}</small>
      </button>)}</div> : <section className={wb.section}>
        {!data.receipts.length && <p>{t('rwEmpty')}</p>}
        {data.receipts.map(row => <article className={wb.card} key={row.evidenceId}><small>{new Date(row.at).toLocaleString()}</small><h3>{t(kindCopy[row.kind][0])}</h3>{row.question && <p>{row.question}</p>}<Button variant="ghost" size="sm" onClick={() => evidence(row.evidenceId)}>{t('rwEvidence')}</Button></article>)}
        <div className={wb.between}><Button variant="ghost" size="sm" disabled={!available || !page} onClick={() => setPage(page - 1)}>{t('wbPrevious')}</Button><small>{t('wbPage').replace('{n}', String(page + 1))}</small><Button variant="ghost" size="sm" disabled={!available || (page + 1) * 20 >= data.total} onClick={() => setPage(page + 1)}>{t('wbNext')}</Button></div>
      </section>}
      <div className={wb.section}><Button variant="ghost" size="sm" onClick={() => chooseView('guide')}>{t('rwGuide')}</Button><Button variant="ghost" size="sm" onClick={() => chooseView('family')}>{t('rwFamily')}</Button></div>
    </>}
    {activeView === 'guide' && <><p>{t('rwRules')}</p>{(['try', 'progress', 'remember'] as const).map(kind => <article className={wb.card} key={kind}>{encouragement(kind)}</article>)}<p className={wb.muted}>{t('rwNoLoss')}</p></>}
    {activeView === 'card' && <div className={css.celebration}><Art theme={theme} character={cards[cardIndex]![0]} /><h2>{t(cards[cardIndex]![1])}</h2><p>{cardIndex <= current ? t(cards[cardIndex]![2]) : t('rwLocked').replace('{n}', String(cardIndex * 5 - data.count))}</p><Button variant="primary" onClick={() => chooseView('album')}>{t('rwAlbum')}</Button><Button variant="ghost" onClick={home}>{t('wbHome')}</Button></div>}
    {activeView === 'answer' && answer && <section className={wb.stack}>
      <small>{t(answer.source === 'classroom' ? 'wbOfficial' : 'wbInteractive')}</small><h3>{answer.question}</h3><p>{t('contentAnswer')}: {answer.answer}</p>{answer.recording && <small>{t('recentRecording')}</small>}
      <small>{t(answer.hint === 'independent' ? 'wbIndependent' : answer.hint === 'assisted' ? 'wbHelped' : 'wbHintUnknown')}</small>
      <p>{answer.feedback}</p><Button variant="ghost" onClick={() => evidence(answer.id)}>{t('rwEvidence')}</Button>
      <Button variant="primary" disabled={busy || !available} onClick={() => void run({ action: 'claim', evidenceId: answer.id }, result => {
        if (result.added && result.receipt) { setReceipt(result.receipt); setDioramaCelebrating(true); chooseView('celebration') }
        else { notify(t('rwDuplicate'), true); chooseView('album') }
      })}>{t('rwFinish')}</Button>
    </section>}
    {activeView === 'celebration' && receipt && <div className={css.celebration} role="status">
      <small>{t('rwEarned')}</small><Art theme={theme} character={receipt.step <= 15 && receipt.step % 5 === 0 ? cards[Math.floor(receipt.step / 5)]![0] : ''} />
      {encouragement(receipt.kind)}
      {receipt.step <= 15 && receipt.step % 5 === 0 && <h3>{t(cards[Math.floor(receipt.step / 5)]![1])}</h3>}
      <Button variant="primary" onClick={() => chooseView('album')}>{t('rwAlbum')}</Button><Button variant="ghost" onClick={home}>{t('rwToday')}</Button><small>{t('rwRestDone')}</small>
    </div>}
    {activeView === 'family' && <>
      <small>{t('rwFamilyIntro')}</small><h2>{t('rwFamilyTitle')}</h2>
      {settings.agreement && <article className={wb.card}><small>{t(settings.agreement.fulfilledAt !== null ? 'rwFamilyDone' : data.agreementProgress >= 5 ? 'rwFamilyReady' : 'rwFamilyWaiting')}</small><h3>{settings.agreement.title}</h3><Marks count={data.agreementProgress} t={t} />
        {data.agreementProgress >= 5 && settings.agreement.fulfilledAt === null && <Button variant="primary" disabled={busy || !available} onClick={() => void run({ action: 'fulfill', revision: settings.revision }, () => notify(t('rwSaved'), true))}>{t('rwFamilyMark')}</Button>}
      </article>}
      <form className={wb.form} onSubmit={event => { event.preventDefault(); void run({ action: 'agreement', revision: draft?.revision ?? settings.revision, title: draft?.title ?? '' }, () => { setDraft(undefined); notify(t('rwSaved'), true) }) }}>
        <label>{t('rwFamilyLabel')}<textarea value={draft?.title ?? ''} required maxLength={80} disabled={busy} onChange={event => setDraft({ title: event.target.value, revision: draft?.revision ?? settings.revision })} /></label>
        <p className={wb.muted}>{t('rwFamilyHelp')}</p>
        {settings.agreement && <p className={wb.notice}>{t('rwFamilyReplaceHelp')}</p>}
        {conflict && <div role="alert"><p>{t('rwConflict')}</p><Button variant="ghost" onClick={() => setDraft({ title: draft.title, revision: settings.revision })}>{t('rwRebase')}</Button></div>}
        <Button variant="primary" type="submit" disabled={busy || !available || !!conflict || !draft?.title.trim()}>{t(settings.agreement ? 'rwFamilyReplace' : 'rwFamilySave')}</Button>
      </form>
    </>}
  </div>
}
