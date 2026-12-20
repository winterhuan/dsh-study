/** Deterministic, zero-hallucination HyperFrames explainer builder for rolling seven-day family reviews. */
import {
  EXPLAINER_ISLAND_TYPE,
  validateExplainerDocument,
  type ExplainerManifest,
  type ExplainerMeta,
} from '../../explainer-meta.ts'
import { REWARD_THEME_ITEM_IDS, type RewardTheme, type RewardView } from '../rewards/schema.ts'
import type { WeeklyReview } from '../profile/review.ts'
import { isDioramaSnapshotDataUrl, readLatestDioramaSnapshot } from './diorama-snapshot.ts'
import { rewardZh } from './reward-copy.ts'

/** Real growth-diorama facts supplied by the rewards ledger for the weekly recap movie. */
export interface WeeklyDioramaHighlight {
  /** Currently selected reward theme. */
  theme: RewardTheme
  /** Total growth marks accumulated in the rewards ledger. */
  count: number
  /** Localized names of collectibles actually unlocked by the current mark count. */
  unlockedNames: readonly string[]
  /** Growth marks earned inside the rolling review window. */
  recentMarksInWindow: number
  /** Optional validated PNG data URL captured from the live 3D diorama stage. */
  snapshotDataUrl?: string | undefined
  /** Optional parent-child agreement title recorded by the learner. */
  agreementTitle?: string | undefined
  /** Agreement progress from 0 to 5 when an agreement exists. */
  agreementProgress?: number | undefined
  /** Whether the recorded agreement has been marked fulfilled. */
  agreementFulfilled?: boolean | undefined
}

const REWARD_ITEM_NAMES: Record<string, string> = {
  shell: rewardZh.rwShell,
  otter: rewardZh.rwOtter,
  turtle: rewardZh.rwTurtle,
  whale: rewardZh.rwWhale,
  sprout: rewardZh.rwSprout,
  fox: rewardZh.rwFox,
  pond: rewardZh.rwPond,
  newSprout: rewardZh.rwNewSprout,
  planet: rewardZh.rwPlanet,
  rocket: rewardZh.rwRocket,
  saturn: rewardZh.rwSaturn,
  probe: rewardZh.rwProbe,
}

const DIORAMA_THEME_COPY: Record<RewardTheme, { name: string; colors: string; accent: string }> = {
  ocean: { name: '海洋探险', colors: '#e0f2fe, #bae6fd', accent: '#0369a1' },
  forest: { name: '森林漫游', colors: '#dcfce7, #bbf7d0', accent: '#15803d' },
  space: { name: '星际旅行', colors: '#ede9fe, #ddd6fe', accent: '#6d28d9' },
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function clipText(raw: string, max: number): string {
  const clean = raw.replace(/\s+/gu, ' ').trim()
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`
}

function formatDate(ms: number): string {
  const d = new Date(ms)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Derive zero-fabrication diorama highlights strictly from the real rewards ledger and a locally saved snapshot.
 * @param rewards - Reward ledger view supplied by the learning profile.
 * @param range - Optional rolling review window used to count recently earned marks.
 * @returns Highlight facts, or null when the learner has not chosen a reward theme yet.
 */
export function buildWeeklyDioramaHighlight(
  rewards: RewardView,
  range?: { from?: number; to?: number },
): WeeklyDioramaHighlight | null {
  const theme = rewards.settings.theme
  if (!theme) return null
  const count = Math.max(0, Math.floor(rewards.count))
  const unlockedCount = Math.min(4, Math.floor(count / 5) + 1)
  const unlockedNames = REWARD_THEME_ITEM_IDS[theme]
    .slice(0, unlockedCount)
    .map(id => REWARD_ITEM_NAMES[id])
    .filter((name): name is string => typeof name === 'string')
  const to = range?.to ?? Date.now()
  const from = range?.from ?? to - 7 * 24 * 60 * 60 * 1000
  const recentMarksInWindow = rewards.receipts.filter(receipt => receipt.at >= from && receipt.at <= to).length
  const snapshot = readLatestDioramaSnapshot(theme)
  const agreement = rewards.settings.agreement
  return {
    theme,
    count,
    unlockedNames,
    recentMarksInWindow,
    ...(snapshot ? { snapshotDataUrl: snapshot.dataUrl } : {}),
    ...(agreement
      ? {
          agreementTitle: agreement.title,
          agreementProgress: rewards.agreementProgress,
          agreementFulfilled: agreement.fulfilledAt !== null,
        }
      : {}),
  }
}

/** Build a validated HyperFrames-compatible weekly review movie strictly from verified WeeklyReview evidence.
 * Never fabricates study durations, scores, or mastery percentages.
 * @param review - Rolling seven-day review derived from source-bound attempts.
 * @param learnerName - Optional learner nickname from profile.
 * @param diorama - Optional real growth-diorama highlight inserted between overview and improvements.
 * @returns Validated ExplainerMeta ready for inline playback, TTS narration, HTML export, or MP4 rendering.
 */
export function buildWeeklyReviewExplainer(
  review: WeeklyReview,
  learnerName = '',
  diorama?: WeeklyDioramaHighlight | null,
): ExplainerMeta {
  const name = clipText(learnerName || '小同学', 24)
  const range = `${formatDate(review.from)} ～ ${formatDate(review.to)}`
  const title = `${name}的近七天学习回顾`

  const impItems = review.improvements.slice(0, 3)
  const diffItems = review.difficulties.slice(0, 3)

  const impHtml = impItems.length > 0
    ? impItems.map((row, idx) => `
      <div class="item-card good" id="imp-${idx}" style="opacity:0;">
        <div class="item-title">✓ ${escapeHtml(clipText(row.topic.title, 42))}</div>
        <div class="item-detail">较早：${escapeHtml(clipText(row.before.question, 46))}</div>
        <div class="item-detail accent-good">后来独立答对：${escapeHtml(clipText(row.after.question, 46))}</div>
      </div>`).join('')
    : `<div class="empty-card" id="imp-0" style="opacity:0;">近七天暂未形成同主题不同题目的前后对照进步记录，继续保持独立练习！</div>`

  const diffHtml = diffItems.length > 0
    ? diffItems.map((row, idx) => `
      <div class="item-card warn" id="diff-${idx}" style="opacity:0;">
        <div class="item-title">△ ${escapeHtml(clipText(row.topic.title, 42))}</div>
        <div class="item-detail">最近遇到困难：${escapeHtml(clipText(row.after.question, 50))}</div>
      </div>`).join('')
    : `<div class="empty-card" id="diff-0" style="opacity:0;">近七天未发现同一主题在不同题目上的重复困难，继续稳步推进！</div>`

  const suggestionHtml = review.suggestion
    ? `<div class="suggest-box" id="s3-suggest" style="opacity:0;">
        <div class="suggest-label">下一步建议一起练</div>
        <div class="suggest-title">${escapeHtml(clipText(review.suggestion.topic.title, 48))}</div>
        <div class="suggest-tip">先说说自己的想法，需要时给一点小提示，再换一道同类题检验。</div>
      </div>`
    : `<div class="suggest-box" id="s3-suggest" style="opacity:0;">
        <div class="suggest-label">下一步建议</div>
        <div class="suggest-title">可以按兴趣自主选一课或做一组小练习</div>
        <div class="suggest-tip">本回顾只统计真实作答，不虚构学习时长或掌握率。</div>
      </div>`

  const impSpeech = impItems.length > 0
    ? `有 ${impItems.length} 个知识点看到了实实在在的进步：${impItems.map(r => clipText(r.topic.title, 20)).join('、')}，从先前需要帮助变成独立答对新题。`
    : '这七天暂时还没有同主题不同题目的前后对照进步记录，坚持练习很快就会看到变化。'

  const diffSpeech = diffItems.length > 0
    ? `还有 ${diffItems.length} 处可以重点陪练：${diffItems.map(r => clipText(r.topic.title, 20)).join('、')}。`
    : '这七天没有发现同一主题上的重复困难，状态很稳。'

  const suggestSpeech = review.suggestion
    ? `接下来推荐一起练「${clipText(review.suggestion.topic.title, 24)}」，先自己讲思路，再换一道新题试试看。`
    : '接下来可以按兴趣自主选课或做一组新练习，继续加油！'

  const hasDiorama = diorama != null
  const dioramaTheme = diorama ? DIORAMA_THEME_COPY[diorama.theme] : undefined
  const dioramaCount = diorama ? Math.max(0, Math.floor(diorama.count)) : 0
  const dioramaRecent = diorama ? Math.max(0, Math.floor(diorama.recentMarksInWindow)) : 0
  const dioramaNames = diorama
    ? diorama.unlockedNames.map(item => clipText(item, 24)).filter(item => item.length > 0)
    : []
  const dioramaSnapshot = diorama?.snapshotDataUrl && isDioramaSnapshotDataUrl(diorama.snapshotDataUrl)
    ? diorama.snapshotDataUrl
    : undefined
  const dioramaAgreementProgress = diorama
    ? Math.max(0, Math.min(5, Math.floor(diorama.agreementProgress ?? 0)))
    : 0
  const dioramaSpeech = diorama && dioramaTheme
    ? [
        `本周的成长生态箱是「${dioramaTheme.name}」，累计点亮了 ${dioramaCount} 枚成长印记，近七天新点亮 ${dioramaRecent} 枚。`,
        `${dioramaNames.length > 0 ? `已经解锁的收藏品有${dioramaNames.join('、')}。` : '还没有解锁收藏品，继续尝试就会遇见新朋友。'}${diorama.agreementTitle ? (diorama.agreementFulfilled ? `亲子约定「${clipText(diorama.agreementTitle, 24)}」已经一起完成啦。` : `亲子约定「${clipText(diorama.agreementTitle, 24)}」正在积累，已完成 ${dioramaAgreementProgress} / 5 小步。`) : ''}`,
      ]
    : []

  const dioramaVisualHtml = dioramaSnapshot
    ? `<img class="diorama-shot" src="${escapeHtml(dioramaSnapshot)}" alt="">`
    : `<div class="diorama-fallback" style="background: linear-gradient(135deg, ${dioramaTheme?.colors ?? '#e0f2fe, #bae6fd'}); color: ${dioramaTheme?.accent ?? '#0369a1'};">
          <div class="diorama-fallback-title">${escapeHtml(dioramaTheme?.name ?? '成长生态箱')}</div>
          <div class="diorama-fallback-hint">主题配色卡片</div>
        </div>`
  const dioramaNamesHtml = dioramaNames.length > 0
    ? dioramaNames.map(item => `<span class="collection-chip">${escapeHtml(item)}</span>`).join('')
    : `<span class="collection-empty">还没有解锁收藏品，继续尝试就会遇见新朋友</span>`
  const dioramaAgreementHtml = diorama && diorama.agreementTitle
    ? `<div class="diorama-agreement" id="diorama-agreement" style="opacity:0;">亲子约定「${escapeHtml(clipText(diorama.agreementTitle, 30))}」：${diorama.agreementFulfilled ? '已经一起完成啦' : `已积累 ${dioramaAgreementProgress} / 5 小步`}</div>`
    : ''
  const dioramaSectionHtml = diorama && dioramaTheme
    ? `
  <section class="scene" data-composition-id="diorama" data-start="5" data-duration="4.5" data-label="本周成长生态箱">
    <div class="kicker">真实成长记录 · 生态箱回顾</div>
    <div class="heading">本周成长生态箱</div>
    <div class="diorama-layout">
      <div class="diorama-visual" id="diorama-main" style="opacity:0;">${dioramaVisualHtml}</div>
      <div class="diorama-info">
        <div class="diorama-theme" id="diorama-theme" style="opacity:0;">${escapeHtml(dioramaTheme.name)}</div>
        <div class="diorama-stats" id="diorama-stat" style="opacity:0;">
          <div class="diorama-stat"><strong>${dioramaCount}</strong><small>累计成长印记</small></div>
          <div class="diorama-stat"><strong>${dioramaRecent}</strong><small>近七天新点亮</small></div>
        </div>
        <div class="diorama-collection" id="diorama-collection" style="opacity:0;">
          <small>已解锁收藏</small>
          <div class="collection-row">${dioramaNamesHtml}</div>
        </div>
        ${dioramaAgreementHtml}
      </div>
    </div>
    <div class="scope-note">只展示探险册中真实记录的印记、收藏与约定进度，不代表掌握率</div>
  </section>
`
    : ''

  const manifest: ExplainerManifest = {
    slides: [
      {
        sceneId: 'overview',
        label: '近七天足迹',
        fragments: [1.8, 4.2],
        fragmentNarrations: [
          `${name}，一起来看看 ${range} 这七天的真实学习足迹吧！`,
          `这七天一共留下了 ${review.count} 次真实作答记录，${impItems.length} 处进步对照，${diffItems.length} 处待继续巩固。`,
        ],
        speakLanguage: 'zh',
      },
      ...(hasDiorama
        ? [{
            sceneId: 'diorama',
            label: '本周成长生态箱',
            fragments: [6.4, 8.1],
            fragmentNarrations: [dioramaSpeech[0] ?? '', dioramaSpeech[1] ?? ''],
            speakLanguage: 'zh' as const,
          }]
        : []),
      {
        sceneId: 'improvements',
        label: '看得见的进步',
        fragments: [hasDiorama ? 12.1 : 7.6],
        fragmentNarrations: [impSpeech],
        speakLanguage: 'zh',
      },
      {
        sceneId: 'next-step',
        label: '一起练什么',
        fragments: hasDiorama ? [15.7, 19.0] : [11.2, 14.5],
        fragmentNarrations: [diffSpeech, suggestSpeech],
        speakLanguage: 'zh',
      },
    ],
    slideSequences: [],
  }

  const impSeek = hasDiorama ? ['9.8', '10.5', '11.2'] : ['5.3', '6.0', '6.7']
  const diffSeek = hasDiorama ? ['13.8', '14.5', '15.2'] : ['9.3', '10.0', '10.7']
  const suggestSeek = hasDiorama ? '16.3' : '11.8'

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px;
    height: 720px;
    font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
    background: #faf7f0;
    color: #1f2937;
    overflow: hidden;
  }
  .scene {
    position: absolute;
    inset: 0;
    padding: 48px 64px;
    display: flex;
    flex-direction: column;
    background: radial-gradient(circle at 86% 14%, #fef3c7 0%, #faf7f0 50%, #eef2ff 100%);
  }
  .kicker { font-size: 22px; font-weight: 700; color: #b45309; letter-spacing: 0.05em; margin-bottom: 10px; }
  .heading { font-size: 46px; font-weight: 800; color: #111827; line-height: 1.2; margin-bottom: 12px; }
  .range { font-size: 26px; color: #4b5563; margin-bottom: 28px; }
  .stat-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 26px; margin-top: 12px; }
  .stat-card {
    background: #ffffff;
    border-radius: 24px;
    padding: 32px 26px;
    border: 3px solid #e5e7eb;
    box-shadow: 0 12px 28px rgba(15, 23, 42, 0.07);
    text-align: center;
  }
  .stat-card.blue { border-color: #3b82f6; }
  .stat-card.green { border-color: #10b981; }
  .stat-card.amber { border-color: #f59e0b; }
  .stat-num { font-size: 76px; font-weight: 900; line-height: 1.05; margin-bottom: 10px; }
  .stat-card.blue .stat-num { color: #1d4ed8; }
  .stat-card.green .stat-num { color: #059669; }
  .stat-card.amber .stat-num { color: #d97706; }
  .stat-label { font-size: 26px; font-weight: 700; color: #374151; }
  .scope-note {
    margin-top: auto;
    font-size: 22px;
    color: #6b7280;
    background: rgba(255,255,255,0.72);
    border-radius: 14px;
    padding: 12px 20px;
    text-align: center;
  }
  .list-col { display: flex; flex-direction: column; gap: 18px; margin-top: 16px; }
  .item-card {
    background: #ffffff;
    border-radius: 20px;
    padding: 20px 28px;
    border-left: 10px solid #10b981;
    box-shadow: 0 8px 22px rgba(15, 23, 42, 0.06);
  }
  .item-card.warn { border-left-color: #f59e0b; }
  .item-title { font-size: 30px; font-weight: 800; color: #111827; margin-bottom: 8px; }
  .item-detail { font-size: 23px; color: #4b5563; line-height: 1.4; }
  .accent-good { color: #047857; font-weight: 700; margin-top: 4px; }
  .empty-card {
    background: #ffffff;
    border-radius: 20px;
    padding: 36px;
    font-size: 28px;
    color: #4b5563;
    line-height: 1.5;
    border: 2px dashed #cbd5e1;
  }
  .two-col { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 28px; margin-top: 14px; flex: 1; align-items: start; }
  .suggest-box {
    background: #1e3a8a;
    color: #ffffff;
    border-radius: 24px;
    padding: 30px 32px;
    box-shadow: 0 14px 32px rgba(30, 58, 138, 0.22);
  }
  .suggest-label { font-size: 22px; font-weight: 700; color: #93c5fd; margin-bottom: 10px; }
  .suggest-title { font-size: 34px; font-weight: 800; line-height: 1.3; margin-bottom: 16px; }
  .suggest-tip { font-size: 23px; color: #dbeafe; line-height: 1.5; }
  .diorama-layout { display: grid; grid-template-columns: 0.95fr 1.05fr; gap: 28px; margin-top: 14px; flex: 1; align-items: stretch; }
  .diorama-visual {
    background: #ffffff;
    border-radius: 24px;
    border: 3px solid #e5e7eb;
    box-shadow: 0 12px 28px rgba(15, 23, 42, 0.07);
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 360px;
  }
  .diorama-shot { width: 100%; height: 100%; object-fit: contain; display: block; }
  .diorama-fallback { width: 100%; min-height: 360px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 28px; text-align: center; }
  .diorama-fallback-title { font-size: 34px; font-weight: 800; }
  .diorama-fallback-hint { font-size: 22px; opacity: 0.78; }
  .diorama-info { display: flex; flex-direction: column; gap: 18px; }
  .diorama-theme { font-size: 30px; font-weight: 800; color: #1f2937; }
  .diorama-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .diorama-stat { background: #ffffff; border-radius: 20px; padding: 20px; border: 3px solid #e5e7eb; text-align: center; }
  .diorama-stat strong { display: block; font-size: 48px; font-weight: 900; color: #1d4ed8; line-height: 1.1; }
  .diorama-stat small { font-size: 20px; color: #4b5563; }
  .diorama-collection { background: #ffffff; border-radius: 20px; padding: 20px 22px; border: 3px solid #e5e7eb; }
  .diorama-collection > small { display: block; font-size: 20px; color: #6b7280; margin-bottom: 10px; }
  .collection-row { display: flex; flex-wrap: wrap; gap: 10px; }
  .collection-chip { font-size: 24px; font-weight: 700; color: #065f46; background: #d1fae5; border-radius: 999px; padding: 8px 18px; }
  .collection-empty { font-size: 22px; color: #6b7280; }
  .diorama-agreement { background: #1e3a8a; color: #ffffff; border-radius: 18px; padding: 16px 20px; font-size: 22px; line-height: 1.45; }
</style>
</head>
<body>
<script type="${EXPLAINER_ISLAND_TYPE}">
${JSON.stringify(manifest, null, 2).replaceAll('<', '\\u003c')}
</script>

<div id="stage" data-width="1280" data-height="720">
  <section class="scene" data-composition-id="overview" data-start="0" data-duration="5" data-label="近七天足迹">
    <div class="kicker">学习成长回顾 · 真实记录版</div>
    <div class="heading" id="s1-title">${escapeHtml(title)}</div>
    <div class="range" id="s1-range">${escapeHtml(range)}</div>
    <div class="stat-row">
      <div class="stat-card blue" id="s1-stat-0" style="opacity:0;">
        <div class="stat-num">${review.count}</div>
        <div class="stat-label">真实作答次数</div>
      </div>
      <div class="stat-card green" id="s1-stat-1" style="opacity:0;">
        <div class="stat-num">${impItems.length}</div>
        <div class="stat-label">前后对照进步</div>
      </div>
      <div class="stat-card amber" id="s1-stat-2" style="opacity:0;">
        <div class="stat-num">${diffItems.length}</div>
        <div class="stat-label">仍需陪练关注</div>
      </div>
    </div>
    <div class="scope-note">回顾仅依据真实提交作答生成；不代表学习时长、发音评分或知识掌握率</div>
  </section>
${dioramaSectionHtml}
  <section class="scene" data-composition-id="improvements" data-start="${hasDiorama ? '9.5' : '5'}" data-duration="4" data-label="看得见的进步">
    <div class="kicker">从需要提示到独立答对新题</div>
    <div class="heading">这七天看得见的进步</div>
    <div class="list-col">${impHtml}</div>
  </section>

  <section class="scene" data-composition-id="next-step" data-start="${hasDiorama ? '13.5' : '9'}" data-duration="6.5" data-label="一起练什么">
    <div class="kicker">查漏补缺 · 下一步计划</div>
    <div class="heading">仍需帮助与下一步陪练</div>
    <div class="two-col">
      <div class="list-col">${diffHtml}</div>
      ${suggestionHtml}
    </div>
  </section>
</div>

<script>
(function () {
  function easeOut(p) { var x = Math.max(0, Math.min(1, p)); return 1 - Math.pow(1 - x, 3); }
  function reveal(id, p) {
    var el = document.getElementById(id);
    if (!el) return;
    var e = easeOut(p);
    el.style.opacity = String(e);
    el.style.transform = 'translateY(' + ((1 - e) * 24).toFixed(1) + 'px)';
  }
  window.__hfSeek = function (t) {
    reveal('s1-stat-0', (t - 1.9) / 0.7);
    reveal('s1-stat-1', (t - 2.5) / 0.7);
    reveal('s1-stat-2', (t - 3.1) / 0.7);
${hasDiorama ? `    reveal('diorama-main', (t - 5.4) / 0.7);
    reveal('diorama-theme', (t - 5.9) / 0.7);
    reveal('diorama-stat', (t - 6.4) / 0.7);
    reveal('diorama-collection', (t - 7.3) / 0.7);
    reveal('diorama-agreement', (t - 8.1) / 0.7);
` : ''}    reveal('imp-0', (t - ${impSeek[0]}) / 0.7);
    reveal('imp-1', (t - ${impSeek[1]}) / 0.7);
    reveal('imp-2', (t - ${impSeek[2]}) / 0.7);
    reveal('diff-0', (t - ${diffSeek[0]}) / 0.7);
    reveal('diff-1', (t - ${diffSeek[1]}) / 0.7);
    reveal('diff-2', (t - ${diffSeek[2]}) / 0.7);
    reveal('s3-suggest', (t - ${suggestSeek}) / 1.1);
  };
})();
</script>
</body>
</html>`

  const validated = validateExplainerDocument(html)
  return {
    kind: 'study-explainer',
    title,
    html: validated.html,
    width: validated.width,
    height: validated.height,
    duration: validated.duration,
    scenes: validated.scenes,
    manifest: validated.manifest,
  }
}
