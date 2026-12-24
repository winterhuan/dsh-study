/** OpenMAIC tools and prompts with persistent textbook generation. */

import type { Context as CordisContext } from '@deepseek-ai/cordis'
import type SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import type SkillService from '@deepseek-ai/dsh-skill'
import type ToolRegistry from '@deepseek-ai/dsh-tools'
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import { generateClassroom } from './client.js'
import type {} from './student/openmaic/service.ts'
import { openmaicRenderTool } from './tool.js'
import { openmaicSkillProvider } from './skill.js'
import { openmaicWidgetTool } from './widget.js'
import { openmaicSlideTool } from './slide.js'
import { studyPracticePackTool } from './practice-pack.js'
import { studyExplainerTool } from './explainer.js'
import { study3dLabTool } from './lab3d.js'

type Context = CordisContext & {
  tools: ToolRegistry
  systemPrompt: SystemPrompt
  skills: SkillService
}

export const name = 'dsh-openmaic'
export const inject = ['tools', 'systemPrompt', 'skills', 'studentOpenmaic']

/** Concise prompt for spatial, measurement and bilingual scene activities. */
export const LAB3D_PROMPT_TEXT = `## Interactive 3D math lab (study_3d_lab)
Use \`study_3d_lab\` for cube-net folding and opposite faces, completing cube nets, voxel structures from front/left/top views, balance scales and equations, box volume and cone/cylinder pouring, or scene-diorama English read-aloud treasure hunts and Chinese poem/text imagery lighting in sequence. Use challenge mode for learner work and keep hints visual and non-spoiling.`

const PROMPT_SECTIONS: readonly (readonly [string, number, string, string])[] = [
  ['tool:dsh-openmaic', 117, 'dsh-openmaic.generate-prompt',
    `## Generate OpenMAIC classroom (openmaic_generate)\nFor a selected textbook course, load the study skill. Share the classroom URL and any OpenMAIC warning.`],
  ['tool:dsh-openmaic-render', 118, 'dsh-openmaic.render-prompt',
    `## Render OpenMAIC teaching card (openmaic_render)\nUse openmaic_render when a visual helps more than text: explaining a concept, giving a custom visual quiz, walking through an algorithm or a multi-step process, or showing a compact diagram. Write the card as an inline HTML fragment (markup + style + optional script, no <!doctype>/<html>/<head>/<body>) using base classes (\`card\`, \`btn\`, \`viz-grid\`, \`viz-row\`) and \`window.openmaicSubmitAnswer(question, answer, targetId)\` for learner answers, then pass it in \`fragment\` with a short \`title\`. For 1–5 standard sequential choice/fill/calculation questions with progressive local hints, prefer \`study_practice_pack\` to avoid rewriting HTML on every turn. Load the \`openmaic-render\` skill only when you need detailed styling or layout examples.`],
  ['tool:dsh-openmaic-widget', 119, 'dsh-openmaic.widget-prompt',
    `## Render OpenMAIC interactive widget (openmaic_widget)\nUse openmaic_widget when the user wants an interactive teaching widget: a simulation, a quiz or puzzle game, or a runnable code challenge. Load the openmaic-widget skill, pick a \`widgetType\` (simulation, game, or code), write the complete HTML document per the template, then call openmaic_widget with it in \`html\`. The code streams as you write it; the tool renders the finished document inline. Prefer it over openmaic_render for anything that should be genuinely interactive.`],
  ['tool:dsh-openmaic-slide', 120, 'dsh-openmaic.slide-prompt',
    `## Render OpenMAIC slide (openmaic_slide)\nUse openmaic_slide when the user wants a structured slide (a single PPT-style page) rendered inline. Load the openmaic-slide skill, write the slide JSON (PPTist-style Slide: viewportSize, viewportRatio, and an elements array of text/image/shape/chart/code/latex/table elements), then call openmaic_slide with it in \`slide\` and a short \`title\`. The tool renders it with OpenMAIC's official renderer, so charts, formulas, and code all render.`],
  ['tool:dsh-study-practice-pack', 121, 'dsh-openmaic.practice-pack-prompt',
    `## Multi-step native practice pack (study_practice_pack)\nUse \`study_practice_pack\` for 1–5 structured questions (choice, fill, calc) such as variant drills, quick textbook comprehension checks, or progressive fill-ins. Include non-spoiler \`hints\` (up to 3 levels) and objective \`acceptedAnswers\` when deterministic checking applies. The client reveals one item at a time, opens local hints instantly, checks objective answers immediately, and escalates misses or open questions back to you.`],
  ['tool:dsh-study-explainer', 122, 'dsh-openmaic.explainer-prompt',
    `## Render animated step-by-step explainer (study_explainer)\nUse \`study_explainer\` when dynamic motion or progressive visual building makes a concept click (e.g. geometry cut-and-paste derivations, fraction partitioning, number-line jumps, carry/borrow steps, poem/story scene walkthroughs, or branching "why?" explanations). Load the \`study-explainer\` skill first, write a self-contained 1280×720 HyperFrames-compatible HTML composition with \`data-composition-id\`/\`data-start\`/\`data-duration\` scenes, a seekable \`window.__hfSeek(t)\` or \`window.__timelines\` animation, and a \`<script type="application/hyperframes-slideshow+json">\` manifest with progressive non-spoiler \`fragments\`, optional branching \`hotspots\`, and concise per-step \`narration\`, then call \`study_explainer\`.`],
  ['tool:dsh-study-lab3d', 123, 'dsh-openmaic.lab3d-prompt', LAB3D_PROMPT_TEXT],
]

const INLINE_TOOLS: readonly (readonly [string, () => ToolDefinition])[] = [
  ['dsh-openmaic.render', openmaicRenderTool],
  ['dsh-openmaic.widget', openmaicWidgetTool],
  ['dsh-openmaic.slide', openmaicSlideTool],
  ['dsh-openmaic.practice-pack', studyPracticePackTool],
  ['dsh-openmaic.explainer', studyExplainerTool],
  ['dsh-openmaic.lab3d', study3dLabTool],
]

const TEXT_OUTPUT = {
  schema: { type: 'string' as const },
  render: (_args: unknown, value: unknown) => [{ type: 'text' as const, text: String(value) }],
}

/** Register classroom generation and the upstream teaching tools in the study preset. */
export function apply(ctx: Context): void {
  const provider = ctx.studentOpenmaic
  ctx.effect(() => ctx.tools.register(defineTool({
    name: 'openmaic_generate',
    description: 'Generate an OpenMAIC classroom (an interactive AI lesson) from a teaching requirement and return a playable classroom URL. Show the full requirement for user confirmation before uploading materials and starting the job.',
    parameters: {
      requirement: { type: 'string', required: true, description: 'Teaching requirements, course language and scene design. The Host attaches the selected material.' },
      blockId: { type: 'string', required: true, description: 'Course id from the textbook selection. Reuse it when retrying or resuming generation.' },
    },
    output: TEXT_OUTPUT,
    timeoutMs: provider.maxWaitMs,
    isConcurrencySafe: () => true,
    execute: (args, execution) => generateClassroom(args, execution),
  })), 'dsh-openmaic.generate')

  for (const [effectName, buildTool] of INLINE_TOOLS) {
    ctx.effect(() => ctx.tools.register(buildTool()), effectName)
  }
  ctx.effect(() => ctx.skills.registerProvider(() => openmaicSkillProvider), 'dsh-openmaic.skill')
  for (const [sectionName, order, effectName, text] of PROMPT_SECTIONS) {
    ctx.effect(() => ctx.systemPrompt.section({ name: sectionName, order, text }), effectName)
  }
}
