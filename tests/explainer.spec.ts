/** Unit tests for `study_explainer` HyperFrames slideshow validation and tool execution. */
import { describe, expect, it } from 'vitest'
import {
  EXPLAINER_ISLAND_TYPE,
  STUDY_EXPLAINER_TOOL_NAME,
  buildExplainerSteps,
  explainerMetaFrom,
  studyExplainerTool,
  validateExplainerDocument,
} from '../src/explainer.ts'
import { supportsLocalPractice } from '../src/student/practice/eligibility.ts'

const SAMPLE_HTML = `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>平行四边形面积</title></head>
<body>
<script type="${EXPLAINER_ISLAND_TYPE}">
{
  "slides": [
    {
      "sceneId": "intro",
      "label": "发现问题",
      "fragments": [2.0, 5.0],
      "fragmentNarrations": [
        "看这块平行四边形花坛，底是 6 米，高是 4 米。",
        "斜边是 5 米，猜一猜应该怎么求面积？"
      ]
    },
    {
      "sceneId": "cut-move",
      "label": "剪拼转化",
      "fragments": [8.0, 11.5],
      "fragmentNarrations": [
        "沿着高把左边的小直角三角形剪下来。",
        "水平平移到右边，拼成了一个长方形！"
      ],
      "hotspots": [
        {
          "id": "why-height",
          "label": "为什么沿高剪？",
          "target": "branch-height",
          "region": { "x": 64, "y": 76, "w": 30, "h": 14 }
        }
      ]
    }
  ],
  "slideSequences": [
    {
      "id": "branch-height",
      "label": "高与直角",
      "slides": [
        {
          "sceneId": "height-detail",
          "label": "直角拼接",
          "narration": "沿高剪出直角，才能正好拼成长方形的四个直角。"
        }
      ]
    }
  ]
}
</script>
<div id="stage" data-width="1280" data-height="720">
  <section data-composition-id="intro" data-start="0" data-duration="6" data-label="发现问题"></section>
  <section data-composition-id="cut-move" data-start="6" data-duration="6" data-label="剪拼转化"></section>
  <section data-composition-id="height-detail" data-start="20" data-duration="5" data-label="直角拼接"></section>
</div>
</body>
</html>`

describe('validateExplainerDocument', () => {
  it('validates scenes, fragments, hotspots, branches and builds ordered steps', () => {
    const validated = validateExplainerDocument(SAMPLE_HTML)
    expect(validated.width).toBe(1280)
    expect(validated.height).toBe(720)
    expect(validated.duration).toBe(12)
    expect(validated.scenes.map(s => s.id)).toEqual(['intro', 'cut-move', 'height-detail'])

    const mainSteps = buildExplainerSteps(validated.scenes, validated.manifest.slides)
    expect(mainSteps).toHaveLength(4)
    expect(mainSteps.map(step => ({ sceneId: step.sceneId, from: step.fromTime, to: step.time }))).toEqual([
      { sceneId: 'intro', from: 0, to: 2 },
      { sceneId: 'intro', from: 2, to: 5 },
      { sceneId: 'cut-move', from: 6, to: 8 },
      { sceneId: 'cut-move', from: 8, to: 11.5 },
    ])
    expect(mainSteps[0]!.narration).toContain('底是 6 米')
    expect(mainSteps[3]!.hotspots[0]?.target).toBe('branch-height')

    const branchSteps = buildExplainerSteps(validated.scenes, validated.manifest.slideSequences[0]!.slides)
    expect(branchSteps).toHaveLength(1)
    expect(branchSteps[0]!.fromTime).toBe(20)
    expect(branchSteps[0]!.time).toBe(25)
  })

  it('auto-synthesizes a sequential manifest and embeds the island when none is provided', () => {
    const bare = `<!doctype html><html><body>
      <div data-composition-id="s1" data-start="0" data-duration="4" data-label="第一幕"></div>
      <div data-composition-id="s2" data-start="4" data-duration="5" data-label="第二幕"></div>
    </body></html>`
    const validated = validateExplainerDocument(bare)
    expect(validated.manifest.slides.map(s => s.sceneId)).toEqual(['s1', 's2'])
    expect(validated.html).toContain(EXPLAINER_ISLAND_TYPE)
    expect(validated.duration).toBe(9)
  })

  it('rejects HyperFrames slideshow contract violations with actionable errors', () => {
    expect(() => validateExplainerDocument('<!doctype html><body><p>no scenes</p></body>')).toThrow(/data-composition-id/)

    const badFragment = SAMPLE_HTML.replace('"fragments": [2.0, 5.0]', '"fragments": [2.0, 9.5]')
    expect(() => validateExplainerDocument(badFragment)).toThrow(/outside its scene range/)

    const badTarget = SAMPLE_HTML.replace('"target": "branch-height"', '"target": "missing-seq"')
    expect(() => validateExplainerDocument(badTarget)).toThrow(/unknown slideSequence/)

    const overlap = SAMPLE_HTML.replace('data-composition-id="cut-move" data-start="6"', 'data-composition-id="cut-move" data-start="4"')
    expect(() => validateExplainerDocument(overlap)).toThrow(/overlap/)

    const duplicatedBranch = SAMPLE_HTML.replace('"sceneId": "height-detail"', '"sceneId": "intro"')
    expect(() => validateExplainerDocument(duplicatedBranch)).toThrow(/must not also appear in main slides/)
  })
})

describe('studyExplainerTool', () => {
  it('executes and produces valid persisted presentationMeta', async () => {
    const tool = studyExplainerTool()
    expect(tool.name).toBe(STUDY_EXPLAINER_TOOL_NAME)
    const value = await tool.execute({ title: '平行四边形面积 · 剪拼推导', html: SAMPLE_HTML }, {} as never)
    expect(value.sceneCount).toBe(2)
    expect(value.stepCount).toBe(4)
    expect(value.branchCount).toBe(1)

    const meta = tool.output?.presentationMeta?.({ title: '平行四边形面积 · 剪拼推导', html: SAMPLE_HTML }, value)
    const parsed = explainerMetaFrom(meta)
    expect(parsed?.kind).toBe('study-explainer')
    expect(parsed?.manifest.slides).toHaveLength(2)
  })

  it('routes animated mistake explainers and lesson explainers to conversational tutoring rather than zero-LLM practice', () => {
    expect(supportsLocalPractice({ kind: 'mistake', mistakeId: 'm1', revision: 1 })).toBe(true)
    expect(supportsLocalPractice({ kind: 'mistake', mistakeId: 'm1', revision: 1, explainMode: 'explainer' })).toBe(false)
    expect(supportsLocalPractice({ kind: 'lesson-explainer', bookId: 'b1', lessonId: 'l1', indexSha256: 'a'.repeat(64) })).toBe(false)
  })
})
