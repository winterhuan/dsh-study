/** Collapsible pure client-side math symbol toolbar inserting at the active cursor position. */
import { useState, type RefObject } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'

/** Common primary-math operators, relations, fractions and geometry symbols. */
export const MATH_SYMBOLS = [
  '×', '÷', '＝', '≠', '＜', '＞', '≤', '≥', '≈',
  '(', ')', '/', '……', '²', '³', '°', '∠', '⊥', '∥',
] as const

/** Insert a symbol into a controlled input/textarea value at the current selection range. */
export function insertSymbolAtCursor(
  element: HTMLInputElement | HTMLTextAreaElement | null,
  currentValue: string,
  symbol: string,
): { nextValue: string; nextCursor: number } {
  const start = element?.selectionStart ?? currentValue.length
  const end = element?.selectionEnd ?? start
  const nextValue = currentValue.slice(0, start) + symbol + currentValue.slice(end)
  return { nextValue, nextCursor: start + symbol.length }
}

/** Pure client-side collapsible toolbar for entering primary-math symbols without calling a model. */
export function MathSymbolBar({
  targetRef,
  value,
  onChange,
  toggleLabel,
  toolbarLabel,
  disabled = false,
  defaultOpen = false,
}: {
  targetRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>
  value: string
  onChange(next: string): void
  toggleLabel: string
  toolbarLabel: string
  disabled?: boolean
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div>
        <Button type="button" size="sm" variant={open ? 'outline' : 'ghost'} disabled={disabled} aria-expanded={open} onClick={() => setOpen(v => !v)}>
          {toggleLabel}
        </Button>
      </div>
      {open && (
        <div role="toolbar" aria-label={toolbarLabel} style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {MATH_SYMBOLS.map(symbol => (
            <Button
              key={symbol}
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onMouseDown={event => event.preventDefault()}
              onClick={() => {
                const el = targetRef.current
                const { nextValue, nextCursor } = insertSymbolAtCursor(el, value, symbol)
                onChange(nextValue)
                if (el) {
                  requestAnimationFrame(() => {
                    el.focus()
                    try { el.setSelectionRange(nextCursor, nextCursor) } catch { /* ignore non-selectable inputs */ }
                  })
                }
              }}
            >
              {symbol}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
