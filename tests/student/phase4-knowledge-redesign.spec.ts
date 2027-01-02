import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '../../src/student/client')

function readClientFile(rel: string): string {
  return readFileSync(resolve(ROOT, rel), 'utf8')
}

describe('Phase 4 Warm Study Desk redesign guardrails', () => {
  const phase4CssModules = [
    'learning-content.module.css',
    'plugin.css',
    'knowledge/library.module.css',
    'knowledge/workbooks.module.css',
    'knowledge/graph.module.css',
    'knowledge/bank.module.css',
    'mistakes.module.css',
    'textbooks.module.css',
    'reading-library.module.css',
  ]

  it('uses Warm Study Desk --study-* tokens with zero broken legacy --dsw-alias-text or --dsw-alias-brand vars', () => {
    for (const file of phase4CssModules) {
      const css = readClientFile(file)
      expect(css, `${file} should adopt --study-* tokens`).toContain('--study-')
      expect(css, `${file} must not use legacy --dsw-alias-text-*`).not.toMatch(/--dsw-alias-text-/)
      expect(css, `${file} must not use legacy --dsw-alias-brand-*`).not.toMatch(/--dsw-alias-brand-/)
    }
  })

  it('unifies Chinese, Math, and English subject colors across library, mistakes, and textbooks', () => {
    const subjectCssFiles = [
      'knowledge/library.module.css',
      'mistakes.module.css',
      'textbooks.module.css',
    ]
    for (const file of subjectCssFiles) {
      const css = readClientFile(file)
      expect(css, `${file} must use --study-subj-chinese`).toContain('--study-subj-chinese')
      expect(css, `${file} must use --study-subj-math`).toContain('--study-subj-math')
      expect(css, `${file} must use --study-subj-english`).toContain('--study-subj-english')
      expect(css, `${file} must not bind subjects to generic dsw state colors`).not.toMatch(
        /--dsw-alias-state-(?:success|warn|business)-primary/,
      )
    }
  })

  it('scopes study-surface on all Phase 4 knowledge, mistakes, textbooks, and reading roots', () => {
    const phase4TsxFiles = [
      'learning-content.tsx',
      'knowledge/library.tsx',
      'knowledge/workbooks.tsx',
      'knowledge/graph.tsx',
      'knowledge/bank.tsx',
      'mistakes-view.tsx',
      'mistake-intake.tsx',
      'textbooks-view.tsx',
      'reading-library.tsx',
    ]
    for (const file of phase4TsxFiles) {
      const tsx = readClientFile(file)
      expect(tsx, `${file} should scope study-surface`).toContain('study-surface')
    }
  })
})
