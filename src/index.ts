/** OpenMAIC tools and prompts with persistent textbook generation. */

import type { Context as CordisContext } from '@deepseek-ai/cordis'
import type SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import type SkillService from '@deepseek-ai/dsh-skill'
import type ToolRegistry from '@deepseek-ai/dsh-tools'
import { defineTool } from '@deepseek-ai/dsh-tools'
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

const GENERATE_PROMPT_TEXT = `## Generate OpenMAIC classroom (openmaic_generate)
For a selected textbook course, load the study skill. Share the classroom URL and any OpenMAIC warning.`

const RENDER_PROMPT_TEXT = `## Render OpenMAIC teaching card (openmaic_render)
Use openmaic_render when a visual helps more than text: explaining a concept, giving a custom visual quiz, walking through an algorithm or a multi-step process, or showing a compact diagram. Write the card as an inline HTML fragment (markup + style + optional script, no <!doctype>/<html>/<head>/<body>) using base classes (\`card\`, \`btn\`, \`viz-grid\`, \`viz-row\`) and \`window.openmaicSubmitAnswer(question, answer, targetId)\` for learner answers, then pass it in \`fragment\` with a short \`title\`. For 1–5 standard sequential choice/fill/calculation questions with progressive local hints, prefer \`study_practice_pack\` to avoid rewriting HTML on every turn. Load the \`openmaic-render\` skill only when you need detailed styling or layout examples.`

const PRACTICE_PACK_PROMPT_TEXT = `## Multi-step native practice pack (study_practice_pack)
Use \`study_practice_pack\` for 1–5 structured questions (choice, fill, calc) such as variant drills, quick textbook comprehension checks, or progressive fill-ins. Include non-spoiler \`hints\` (up to 3 levels) and objective \`acceptedAnswers\` when deterministic checking applies. The client reveals one item at a time, opens local hints instantly, checks objective answers immediately, and escalates misses or open questions back to you.`

const WIDGET_PROMPT_TEXT = `## Render OpenMAIC interactive widget (openmaic_widget)
Use openmaic_widget when the user wants an interactive teaching widget: a simulation, a quiz or puzzle game, or a runnable code challenge. Load the openmaic-widget skill, pick a \`widgetType\` (simulation, game, or code), write the complete HTML document per the template, then call openmaic_widget with it in \`html\`. The code streams as you write it; the tool renders the finished document inline. Prefer it over openmaic_render for anything that should be genuinely interactive.`

const SLIDE_PROMPT_TEXT = `## Render OpenMAIC slide (openmaic_slide)
Use openmaic_slide when the user wants a structured slide (a single PPT-style page) rendered inline. Load the openmaic-slide skill, write the slide JSON (PPTist-style Slide: viewportSize, viewportRatio, and an elements array of text/image/shape/chart/code/latex/table elements), then call openmaic_slide with it in \`slide\` and a short \`title\`. The tool renders it with OpenMAIC's official renderer, so charts, formulas, and code all render.`

const EXPLAINER_PROMPT_TEXT = `## Render animated step-by-step explainer (study_explainer)
Use \`study_explainer\` when dynamic motion or progressive visual building makes a concept click (e.g. geometry cut-and-paste derivations, fraction partitioning, number-line jumps, carry/borrow steps, poem/story scene walkthroughs, or branching "why?" explanations). Load the \`study-explainer\` skill first, write a self-contained 1280×720 HyperFrames-compatible HTML composition with \`data-composition-id\`/\`data-start\`/\`data-duration\` scenes, a seekable \`window.__hfSeek(t)\` or \`window.__timelines\` animation, and a \`<script type="application/hyperframes-slideshow+json">\` manifest with progressive non-spoiler \`fragments\`, optional branching \`hotspots\`, and concise per-step \`narration\`, then call \`study_explainer\`.`

/** Concise prompt for spatial, measurement and bilingual scene activities. */
export const LAB3D_PROMPT_TEXT = `## Interactive 3D math lab (study_3d_lab)
Use \`study_3d_lab\` for cube-net folding and opposite faces, completing cube nets, voxel structures from front/left/top views, balance scales and equations, box volume and cone/cylinder pouring, or scene-diorama English read-aloud treasure hunts and Chinese poem/text imagery lighting in sequence. Use challenge mode for learner work and keep hints visual and non-spoiling.`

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
      requirement: {
        type: 'string',
        required: true,
        description: 'Teaching requirements, course language and scene design. The Host attaches the selected material.',
      },
      blockId: {
        type: 'string',
        required: true,
        description: 'Course id from the textbook selection. Reuse it when retrying or resuming generation.',
      },
    },
    output: TEXT_OUTPUT,
    timeoutMs: provider.maxWaitMs,
    isConcurrencySafe: () => true,
    execute: (args, execution) => generateClassroom(args, execution),
  })), 'dsh-openmaic.generate')

  ctx.effect(() => ctx.tools.register(openmaicRenderTool()), 'dsh-openmaic.render')

  ctx.effect(() => ctx.tools.register(openmaicWidgetTool()), 'dsh-openmaic.widget')

  ctx.effect(() => ctx.tools.register(openmaicSlideTool()), 'dsh-openmaic.slide')

  ctx.effect(() => ctx.tools.register(studyPracticePackTool()), 'dsh-openmaic.practice-pack')

  ctx.effect(() => ctx.tools.register(studyExplainerTool()), 'dsh-openmaic.explainer')
  ctx.effect(() => ctx.tools.register(study3dLabTool()), 'dsh-openmaic.lab3d')

  ctx.effect(() => ctx.skills.registerProvider(() => openmaicSkillProvider), 'dsh-openmaic.skill')

  ctx.effect(() => ctx.systemPrompt.section({
    name: 'tool:dsh-openmaic',
    order: 117,
    text: GENERATE_PROMPT_TEXT,
  }), 'dsh-openmaic.generate-prompt')

  ctx.effect(() => ctx.systemPrompt.section({
    name: 'tool:dsh-openmaic-render',
    order: 118,
    text: RENDER_PROMPT_TEXT,
  }), 'dsh-openmaic.render-prompt')

  ctx.effect(() => ctx.systemPrompt.section({
    name: 'tool:dsh-openmaic-widget',
    order: 119,
    text: WIDGET_PROMPT_TEXT,
  }), 'dsh-openmaic.widget-prompt')

  ctx.effect(() => ctx.systemPrompt.section({
    name: 'tool:dsh-openmaic-slide',
    order: 120,
    text: SLIDE_PROMPT_TEXT,
  }), 'dsh-openmaic.slide-prompt')

  ctx.effect(() => ctx.systemPrompt.section({
    name: 'tool:dsh-study-practice-pack',
    order: 121,
    text: PRACTICE_PACK_PROMPT_TEXT,
  }), 'dsh-openmaic.practice-pack-prompt')

  ctx.effect(() => ctx.systemPrompt.section({
    name: 'tool:dsh-study-explainer',
    order: 122,
    text: EXPLAINER_PROMPT_TEXT,
  }), 'dsh-openmaic.explainer-prompt')
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'tool:dsh-study-lab3d',
    order: 123,
    text: LAB3D_PROMPT_TEXT,
  }), 'dsh-openmaic.lab3d-prompt')
}
