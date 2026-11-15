'use client'

import { useElementWidth } from '@/lib/useElementWidth'
import { ChartTable, ChartTip, type Tip } from './ChartTip'
import { lastWithValue, useChartCursor } from './useChartCursor'

/** `value` null = not reached yet (no column, faint label). */
export type Column = { label: string; short?: string; value: number | null; tip: Tip }

const HEIGHT = 176
const M = { top: 20, bottom: 28 }
const RADIUS = 4

/** A column with its top corners rounded, standing on the baseline. */
function columnPath(cx: number, w: number, base: number, h: number) {
  const r = Math.min(RADIUS, h, w / 2)
  const l = cx - w / 2
  const t = base - h
  return `M${l},${base} V${t + r} Q${l},${t} ${l + r},${t} H${l + w - r} Q${l + w},${t} ${l + w},${t + r} V${base} Z`
}

/** One column per period (e.g. recorded days per month) on a fixed 0–`max` scale, the value on each cap. */
export function MonthColumns({ columns, max, title }: { columns: Column[]; max: number; title: string }) {
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const n = columns.length
  const slot = width / Math.max(1, n)
  const bar = Math.min(24, slot * 0.6)
  const base = HEIGHT - M.bottom
  const innerH = base - M.top
  const x = (i: number) => slot * i + slot / 2
  const h = (v: number) => (Math.min(v, max) / max) * innerH
  const { active, svgProps } = useChartCursor(n, x, lastWithValue(columns))
  const useShort = columns.some((c) => c.short) && slot < 34
  const hovered = active != null ? columns[active] : null

  return (
    <div ref={ref} className="relative">
      <svg width={width} height={HEIGHT} role="img" aria-label={title} className="block touch-pan-y select-none overflow-visible" {...svgProps}>
        <line x1={0} x2={width} y1={base} y2={base} stroke="var(--color-line-strong)" />
        {columns.map((c, i) => {
          const dim = active != null && active !== i
          return (
            <g key={i} opacity={dim ? 0.45 : 1}>
              {c.value != null && c.value > 0 && <path d={columnPath(x(i), bar, base, h(c.value))} fill="var(--color-accent)" />}
              {c.value != null && (
                <text
                  x={x(i)}
                  y={base - h(c.value) - 6}
                  textAnchor="middle"
                  fontSize="11"
                  fill={c.value ? 'var(--color-ink)' : 'var(--color-faint)'}
                  className="tabular-nums"
                >
                  {c.value}
                </text>
              )}
              <text
                x={x(i)}
                y={HEIGHT - 8}
                textAnchor="middle"
                fontSize="11"
                fill={c.value == null ? 'var(--color-faint)' : 'var(--color-muted)'}
                className="tabular-nums"
              >
                {useShort ? (c.short ?? c.label) : c.label}
              </text>
            </g>
          )
        })}
      </svg>
      {hovered && active != null && (
        <ChartTip tip={hovered.tip} x={x(active)} y={base - h(hovered.value ?? 0)} width={width} />
      )}
      <ChartTable caption={title} rows={columns.map((c) => c.tip)} />
    </div>
  )
}
