'use client'

import { useRef, useState, type PointerEvent } from 'react'
import { HabitMark } from '@/components/habits/HabitIcon'
import { ChartTip } from './ChartTip'

export type TrackerDay = { label: string; /** "11月3日 週一" */ long: string; today: boolean }
export type TrackerRow = {
  id: number
  name: string
  /** Shape index, as in the month calendar. */
  mark: number
  /** Per day: ticked, not ticked, or null = not reached yet. */
  cells: (boolean | null)[]
  count: number
  /** Ticks the weekly target asks for this month; null before the habit existed. */
  target: number | null
}

/** A row of day squares per habit; hover a square for the day. */
export function HabitTracker({ days, rows }: { days: TrackerDay[]; rows: TrackerRow[] }) {
  const box = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<{ row: number; col: number; x: number; y: number; bottom: number; width: number } | null>(null)
  const columns = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }

  const onOver = (e: PointerEvent<HTMLDivElement>) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-cell]')
    const container = box.current
    if (!cell || !container) return setHover(null)
    const [row, col] = cell.dataset.cell!.split(':').map(Number)
    const r = cell.getBoundingClientRect()
    const c = container.getBoundingClientRect()
    setHover({ row, col, x: r.left + r.width / 2 - c.left, y: r.top - c.top, bottom: r.bottom - c.top, width: c.width })
  }

  const hovered = hover ? { row: rows[hover.row], day: days[hover.col] } : null
  const state = hovered?.row.cells[hover!.col]

  return (
    <div ref={box} className="relative" onPointerOver={onOver} onPointerLeave={() => setHover(null)}>
      <div aria-hidden className="space-y-3 md:space-y-1.5">
        <div className="flex items-end md:gap-3">
          <span className="hidden md:block md:w-28 md:shrink-0" />
          <div className="grid flex-1 gap-[2px] md:gap-[3px]" style={columns}>
            {days.map((d, i) => (
              <span
                key={i}
                className={`text-center text-[10px] tabular-nums ${d.today ? 'font-semibold text-ink-strong' : 'text-faint'} ${i % 7 === 0 ? '' : 'invisible md:visible'}`}
              >
                {d.label}
              </span>
            ))}
          </div>
          <span className="hidden md:block md:w-12 md:shrink-0" />
        </div>
        {rows.map((row, r) => (
          <div key={row.id} className="md:flex md:items-center md:gap-3">
            <div className="mb-1.5 flex items-center justify-between gap-2 md:mb-0 md:w-28 md:shrink-0">
              <span className="flex min-w-0 items-center gap-2 text-sm text-ink">
                <HabitMark index={row.mark} on />
                <span className="truncate">{row.name}</span>
              </span>
              <span className="text-xs text-muted tabular-nums md:hidden">
                {row.count}
                {row.target != null && ` / ${row.target}`}
              </span>
            </div>
            <div className="grid flex-1 gap-[2px] md:gap-[3px]" style={columns}>
              {row.cells.map((on, c) => (
                <span
                  key={c}
                  data-cell={`${r}:${c}`}
                  className={`aspect-square rounded-[3px] ${
                    on ? 'bg-accent' : on === false ? 'bg-sunken' : 'border border-line'
                  } ${days[c].today ? 'outline-1 outline-offset-1 outline-ink-strong' : ''} ${
                    hover && hover.col === c && hover.row === r ? 'opacity-70' : ''
                  }`}
                />
              ))}
            </div>
            <span className="hidden text-right text-xs text-muted tabular-nums md:block md:w-12 md:shrink-0">
              <span className="font-semibold text-ink-strong">{row.count}</span>
              {row.target != null && ` / ${row.target}`}
            </span>
          </div>
        ))}
      </div>
      <ul className="sr-only">
        {rows.map((row) => (
          <li key={row.id}>
            {row.name}：{row.count} 天{row.target != null ? `，目標約 ${row.target} 天` : ''}；
            完成的日子：{row.cells.flatMap((on, i) => (on ? [days[i].long] : [])).join('、') || '沒有'}
          </li>
        ))}
      </ul>
      {hovered && hover && (
        <ChartTip
          tip={{
            value: state ? '完成' : state === false ? '沒做' : '還沒到',
            label: `${hovered.day.long} · ${hovered.row.name}`,
          }}
          x={hover.x}
          y={hover.y}
          yBelow={hover.bottom}
          width={hover.width}
        />
      )}
    </div>
  )
}
