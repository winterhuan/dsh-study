import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC_ROOT = resolve(import.meta.dirname, '../../src')

function readSrcFile(rel: string): string {
  return readFileSync(resolve(SRC_ROOT, rel), 'utf8')
}

describe('Phase 5 Exam Workbench, A4 Print Isolation, and Teaching Aids guardrails', () => {
  const phase5CssModules = [
    'student/client/exams.module.css',
    'student/client/learning.module.css',
    'student/client/practice-play-skins.module.css',
    'student/client/micro-adventure.module.css',
    'student/client/phonics-chips.module.css',
    'student/client/reward-diorama.module.css',
    'student/client/lab3d/lab3d.module.css',
    'student/client/openmaic-settings.module.css',
    'client/explainer-card.module.css',
  ]

  it('migrates all Phase 5 CSS modules to Warm Study Desk --study-* tokens with zero broken legacy variables', () => {
    for (const file of phase5CssModules) {
      const css = readSrcFile(file)
      expect(css, `${file} should adopt --study-* tokens`).toContain('--study-')
      expect(css, `${file} must not use legacy --dsw-alias-text-*`).not.toMatch(/--dsw-alias-text-/)
      expect(css, `${file} must not use legacy --dsw-alias-brand-*`).not.toMatch(/--dsw-alias-brand-/)
      expect(css, `${file} must not use undefined --dsw-alias-accent-*`).not.toMatch(/--dsw-alias-accent-/)
      expect(css, `${file} must not use undefined --dsw-alias-status-*`).not.toMatch(/--dsw-alias-status-/)
      expect(css, `${file} must not use undefined --color-info/warning/success`).not.toMatch(/--color-(?:info|warning|success)/)
    }
  })

  it('applies unified Chinese, Math, and English subject colors in exams and phonics chips', () => {
    for (const file of ['student/client/exams.module.css', 'student/client/phonics-chips.module.css']) {
      const css = readSrcFile(file)
      expect(css, `${file} must use --study-subj-chinese`).toContain('--study-subj-chinese')
      expect(css, `${file} must use --study-subj-math`).toContain('--study-subj-math')
      expect(css, `${file} must use --study-subj-english`).toContain('--study-subj-english')
    }
  })

  it('keeps A4 printable worksheet styles strictly isolated in design-system/print.module.css', () => {
    const printCss = readSrcFile('student/client/design-system/print.module.css')
    const examsCss = readSrcFile('student/client/exams.module.css')
    const examsPaperTsx = readSrcFile('student/client/exams-paper.tsx')

    expect(examsPaperTsx).toContain("./design-system/print.module.css")
    expect(examsPaperTsx).toContain('@page{size:A4;margin:10mm}')
    expect(examsPaperTsx).toContain('color:black;background:white')

    expect(printCss).toContain('color-scheme: light;')
    expect(printCss).toContain('background: #ffffff;')
    expect(printCss).toContain('color: #111111;')
    expect(printCss).toContain('width: 190mm;')
    expect(printCss).toContain('height: 277mm;')
    expect(printCss).toContain('--study-ink: #111111;')
    expect(printCss).toContain('--study-paper-bg: #ffffff;')
    expect(printCss).toContain('.tianziBox')
    expect(printCss).toContain('.englishFourLine')
    expect(printCss).toContain('.calcGrid')

    expect(examsCss).not.toMatch(/^\.printPage\b/m)
    expect(examsCss).not.toMatch(/^\.tianziBox\b/m)
    expect(examsCss).not.toMatch(/^\.englishFourLine\b/m)
    expect(examsCss).not.toMatch(/^\.calcGrid\b/m)
  })

  it('scopes study-surface on all Phase 5 exam, teaching-aid, practice, and settings roots', () => {
    const phase5TsxFiles = [
      'student/client/exams-view.tsx',
      'student/client/teaching-aids.tsx',
      'student/client/tutoring-answer.tsx',
      'student/client/listening-practice.tsx',
      'student/client/recitation-practice.tsx',
      'student/client/openmaic-settings.tsx',
      'client/PracticePackCard.tsx',
      'client/Lab3dCard.tsx',
      'client/ExplainerCard.tsx',
    ]
    for (const file of phase5TsxFiles) {
      const tsx = readSrcFile(file)
      expect(tsx, `${file} should scope study-surface`).toContain('study-surface')
    }
  })
})
