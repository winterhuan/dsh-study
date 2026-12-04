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

type Context = CordisContext & {
  tools: ToolRegistry
  systemPrompt: SystemPrompt
  skills: SkillService
}

export const name = 'dsh-openmaic'
export const inject = ['tools', 'systemPrompt', 'skills', 'studentOpenmaic']

const GENERATE_PROMPT_TEXT = `## Generate OpenMAIC classroom (openmaic_generate)
Use openmaic_generate when the user asks you to create or prepare a lesson, course, or classroom (for example "帮我做一节 XX 课" or "make a lesson about X"). Put the teaching requirement in \`requirement\`. The tool submits an async job to open.maic.chat, waits for it, and returns a playable classroom URL. Only pass the optional flags (language, enableWebSearch, enableImageGeneration, enableVideoGeneration, enableTTS, agentMode) when the user actually asked for them. On success, show the returned Classroom URL to the user as a bare link they can open.`

const RENDER_PROMPT_TEXT = `## Render OpenMAIC teaching card (openmaic_render)
Use openmaic_render when a visual helps more than text: explaining a concept, giving a quiz, walking through an algorithm or a multi-step process, or showing a slide. Write the card as an inline HTML fragment (markup + style + optional script, no <!doctype>/<html>/<head>/<body>) and pass it in \`fragment\` with a short \`title\`. Load the openmaic-render skill for the fragment contract before the first call.`

const WIDGET_PROMPT_TEXT = `## Render OpenMAIC interactive widget (openmaic_widget)
Use openmaic_widget when the user wants an interactive teaching widget: a simulation, a quiz or puzzle game, or a runnable code challenge. Load the openmaic-widget skill, pick a \`widgetType\` (simulation, game, or code), write the complete HTML document per the template, then call openmaic_widget with it in \`html\`. The code streams as you write it; the tool renders the finished document inline. Prefer it over openmaic_render for anything that should be genuinely interactive.`

const SLIDE_PROMPT_TEXT = `## Render OpenMAIC slide (openmaic_slide)
Use openmaic_slide when the user wants a structured slide (a single PPT-style page) rendered inline. Load the openmaic-slide skill, write the slide JSON (PPTist-style Slide: viewportSize, viewportRatio, and an elements array of text/image/shape/chart/code/latex/table elements), then call openmaic_slide with it in \`slide\` and a short \`title\`. The tool renders it with OpenMAIC's official renderer, so charts, formulas, and code all render.`

const TEXT_OUTPUT = {
  schema: { type: 'string' as const },
  render: (_args: unknown, value: unknown) => [{ type: 'text' as const, text: String(value) }],
}

/** Register classroom generation and the upstream teaching tools in the study preset. */
export function apply(ctx: Context): void {
  const provider = ctx.studentOpenmaic

  ctx.effect(() => ctx.tools.register(defineTool({
    name: 'openmaic_generate',
    description: 'Generate an OpenMAIC classroom (an interactive AI lesson) from a teaching requirement and return a playable classroom URL. Submit the requirement, wait for the async generation job, and hand back the link.',
    parameters: {
      requirement: {
        type: 'string',
        required: true,
        description: 'What the lesson should teach, in natural language, e.g. "quantum physics for beginners" or "帮我做一节量子物理入门课".',
      },
      language: {
        type: 'string',
        enum: ['zh-CN', 'en-US'],
        description: 'Language of the generated classroom. zh-CN (Chinese) or en-US (English).',
      },
      enableWebSearch: {
        type: 'boolean',
        description: 'Let the generation pipeline search the web for up-to-date material.',
      },
      enableImageGeneration: {
        type: 'boolean',
        description: 'Generate images for the lesson slides.',
      },
      enableVideoGeneration: {
        type: 'boolean',
        description: 'Generate video for the lesson.',
      },
      enableTTS: {
        type: 'boolean',
        description: 'Enable text-to-speech narration for the classroom agents.',
      },
      agentMode: {
        type: 'string',
        enum: ['default', 'generate'],
        description: 'Generation mode. default or generate.',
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
}
