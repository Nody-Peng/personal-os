'use client'

import { useState, type KeyboardEvent, type PointerEvent } from 'react'

const KEYS: Record<string, (at: number, count: number) => number> = {
  ArrowLeft: (at) => at - 1,
  ArrowRight: (at) => at + 1,
  Home: () => 0,
  End: (_, count) => count - 1,
}

/** Index of the last item with a value (where the keyboard cursor starts), or 0. */
export function lastWithValue(items: { value: number | null }[]): number {
  for (let i = items.length - 1; i >= 0; i--) if (items[i].value != null) return i
  return 0
}

/**
 * The point of a chart being looked at: the one nearest the pointer by x, or
 * moved with ← → Home End once the chart has the focus (starting at `start`).
 */
export function useChartCursor(count: number, xOf: (i: number) => number, start = count - 1) {
  const [active, setActive] = useState<number | null>(null)

  const nearest = (e: PointerEvent<SVGSVGElement>) => {
    if (!count) return
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    let best = 0
    for (let i = 1; i < count; i++) if (Math.abs(xOf(i) - px) < Math.abs(xOf(best) - px)) best = i
    setActive(best)
  }

  const step = (e: KeyboardEvent<SVGSVGElement>) => {
    const move = KEYS[e.key]
    if (!move || !count) return
    e.preventDefault()
    setActive((at) => Math.min(count - 1, Math.max(0, move(at ?? start, count))))
  }

  return {
    active,
    svgProps: {
      tabIndex: 0,
      onPointerMove: nearest,
      onPointerDown: nearest,
      onPointerLeave: () => setActive(null),
      onKeyDown: step,
      onFocus: () => setActive((at) => at ?? start),
      onBlur: () => setActive(null),
    },
  }
}
