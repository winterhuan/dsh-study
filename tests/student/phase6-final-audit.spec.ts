import { readdirSync, readFileSync, statSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC_ROOT = resolve(import.meta.dirname, '../../src')

function collectFiles(dir: string, suffix: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) out.push(...collectFiles(full, suffix))
    else if (entry.endsWith(suffix)) out.push(full)
  }
  return out.sort()
}

describe('Phase 6 Warm Study Desk final audit & polish guardrails', () => {
  const allCssFiles = collectFiles(SRC_ROOT, '.css')

  it('keeps DSH host token bridging strictly inside tokens.css and print.module.css across all CSS files', () => {
    const allowedHostTokenFiles = new Set([
      'student/client/design-system/tokens.css',
      'student/client/design-system/print.module.css',
    ])

    for (const fullPath of allCssFiles) {
      const rel = relative(SRC_ROOT, fullPath).replace(/\\/gu, '/')
      const css = readFileSync(fullPath, 'utf8')
      if (allowedHostTokenFiles.has(rel)) continue
      expect(css, `${rel} should consume --study-* tokens instead of raw --dsw-alias-*`).not.toMatch(/--dsw-alias-/)
      expect(css, `${rel} should consume --study-radius-* instead of raw --dsw-radius-*`).not.toMatch(/--dsw-radius-/)
      expect(css, `${rel} should consume --study-font-* instead of raw --dsw-font-family`).not.toMatch(/--dsw-font-family/)
      expect(css, `${rel} must not use undefined --color-info/warning/success vars`).not.toMatch(/--color-(?:info|warning|success)/)
    }
  })

  it('supports dark theme selectors and prefers-reduced-motion accessibility rules globally', () => {
    const tokens = readFileSync(resolve(SRC_ROOT, 'student/client/design-system/tokens.css'), 'utf8')
    const reset = readFileSync(resolve(SRC_ROOT, 'student/client/design-system/reset.css'), 'utf8')
    const openmaicCard = readFileSync(resolve(SRC_ROOT, 'client/OpenmaicCard.tsx'), 'utf8')

    expect(tokens).toContain('[data-ds-dark-theme]')
    expect(tokens).toContain("[data-theme='dark']")
    expect(tokens).toContain("[data-color-scheme='dark']")
    expect(tokens).toContain('--study-subj-chinese: #b06d3b;')
    expect(tokens).toContain('--study-subj-math: #2f7d62;')
    expect(tokens).toContain('--study-subj-english: #3b6fb6;')

    expect(reset).toContain('.study-surface :focus-visible')
    expect(reset).toContain('prefers-reduced-motion: reduce')
    expect(openmaicCard).toContain("'data-ds-dark-theme'")
  })

  it('scopes study-surface across floating companion overlays, embedded teaching cards, and column arithmetic inputs', () => {
    const roots = [
      'student/client/companion/CompanionOverlay.tsx',
      'student/client/companion/CompanionStage.tsx',
      'student/client/math-column-calc.tsx',
      'student/client/app/register.tsx',
      'client/OpenmaicCard.tsx',
      'client/SlideCard.tsx',
      'client/WidgetCard.tsx',
      'client/StreamingWidgetPreview.tsx',
    ]
    for (const rel of roots) {
      const source = readFileSync(resolve(SRC_ROOT, rel), 'utf8')
      expect(source, `${rel} should scope study-surface`).toContain('study-surface')
    }
  })
})
