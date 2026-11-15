'use client'

import { useElementWidth } from '@/lib/useElementWidth'
import { ChartTable, ChartTip, type Tip } from './ChartTip'
import { lastWithValue, useChartCursor } from './useChartCursor'

/** `label` is the x-axis text (none = unlabelled); `short` replaces it when space is tight. */
export type LinePoint = { label?: string; short?: string; value: number | null; tip: Tip }

const HEIGHT = 176
const M = { top: 14, right: 60, bottom: 28, left: 26 }
const ACCENT = 'var(--color-accent)'

/**
 * Energy (1–5) over days or months: gaps where nothing was recorded, the mean
 * as a hairline. Pass `average` when points are themselves means (months), so
 * the line shows the mean of the days like the summary tiles do.
 */
export function EnergyLine({ points, title, average }: { points: LinePoint[]; title: string; average?: number | null }) {
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const innerW = Math.max(80, width - M.left - M.right)
  const innerH = HEIGHT - M.top - M.bottom
  const n = points.length
  const gap = n > 1 ? innerW / (n - 1) : innerW
  const x = (i: number) => M.left + (n <= 1 ? innerW / 2 : i * gap)
  const y = (v: number) => M.top + (1 - (v - 1) / 4) * innerH

  const values = points.flatMap((p) => (p.value == null ? [] : [p.value]))
  const avg = average !== undefined ? average : values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
  const last = lastWithValue(points)
  const { active, svgProps } = useChartCursor(n, x, last)

  // One path per run of points with a value.
  const runs: string[] = []
  let run: string[] = []
  points.forEach((p, i) => {
    if (p.value == null) {
      if (run.length > 1) runs.push(run.join(' '))
      run = []
      return
    }
    run.push(`${run.length ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)
  })
  if (run.length > 1) runs.push(run.join(' '))

  // Dots only where they have room, plus lone points (no line through them) and the last one.
  const roomy = gap >= 16
  const lone = (i: number) => points[i - 1]?.value == null && points[i + 1]?.value == null
  const useShort = points.some((p) => p.short) && gap < 30
  const hovered = active != null ? points[active] : null

  return (
    <div ref={ref} className="relative">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={avg != null ? `${title}，平均 ${avg.toFixed(1)}（1–5）` : title}
        className="block touch-pan-y select-none overflow-visible"
        {...svgProps}
      >
        {[1, 2, 3, 4, 5].map((v) => (
          <g key={v}>
            <line x1={M.left} x2={M.left + innerW} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
            <text x={M.left - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)" className="tabular-nums">
              {v}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          p.label ? (
            <text key={i} x={x(i)} y={HEIGHT - 8} textAnchor="middle" fontSize="11" fill="var(--color-muted)" className="tabular-nums">
              {useShort ? (p.short ?? p.label) : p.label}
            </text>
          ) : null,
        )}
        {avg != null && (
          <g>
            <line x1={M.left} x2={M.left + innerW} y1={y(avg)} y2={y(avg)} stroke="var(--color-faint)" />
            <text x={M.left + innerW + 8} y={y(avg) + 4} fontSize="11" fill="var(--color-muted)">
              平均 <tspan className="tabular-nums" fill="var(--color-ink-strong)">{avg.toFixed(1)}</tspan>
            </text>
          </g>
        )}
        {hovered && active != null && (
          <line x1={x(active)} x2={x(active)} y1={M.top} y2={M.top + innerH} stroke="var(--color-line-strong)" />
        )}
        {runs.map((d, i) => (
          <path key={i} d={d} fill="none" stroke={ACCENT} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {points.map((p, i) =>
          p.value != null && (roomy || lone(i) || i === last || i === active) ? (
            <circle
              key={i}
              cx={x(i)}
              cy={y(p.value)}
              r={i === active ? 5.5 : 4}
              fill={ACCENT}
              stroke="var(--color-surface)"
              strokeWidth="2"
            />
          ) : null,
        )}
        {!values.length && (
          <text x={M.left + innerW / 2} y={M.top + innerH / 2} textAnchor="middle" fontSize="12" fill="var(--color-muted)">
            還沒有精力紀錄
          </text>
        )}
      </svg>
      {hovered && active != null && (
        <ChartTip tip={hovered.tip} x={x(active)} y={hovered.value != null ? y(hovered.value) : M.top + innerH / 2} width={width} />
      )}
      <ChartTable caption={title} rows={points.map((p) => p.tip)} />
    </div>
  )
}
