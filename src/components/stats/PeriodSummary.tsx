import type { ReactNode } from 'react'
import { HabitMark } from '@/components/habits/HabitIcon'
import { formatMinutes, percent, type PeriodStats } from '@/lib/journalStats'

// Building blocks shared by the month and year summaries (MonthStats, YearStats).

/** The four headline numbers of a period. */
export function PeriodTiles({ stats: s }: { stats: PeriodStats }) {
  const tiles = [
    { label: '有紀錄的天數', value: String(s.recorded), unit: `/ ${s.days} 天` },
    { label: '最長連續', value: String(s.longestStreak), unit: '天' },
    {
      label: 'Important 完成',
      value: s.importantTotal ? `${percent(s.importantDone, s.importantTotal)}%` : '—',
      unit: s.importantTotal ? `${s.importantDone}/${s.importantTotal}` : '',
    },
    { label: '平均精力', value: s.energyAvg != null ? s.energyAvg.toFixed(1) : '—', unit: s.energyAvg != null ? '/ 5' : '' },
  ]
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="min-w-0 rounded-lg bg-sunken px-3 py-2.5">
          <dt className="truncate text-xs text-muted">{t.label}</dt>
          <dd className="mt-0.5 flex items-baseline gap-1">
            <span className="text-xl font-semibold text-ink-strong">{t.value}</span>
            {t.unit && <span className="text-xs text-muted tabular-nums">{t.unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** The smaller numbers as one line ("寫下 4,120 字 · 12 張照片…"); nothing when all are zero. */
export function PeriodFacts({ stats: s, lead = [] }: { stats: PeriodStats; lead?: string[] }) {
  const facts = [
    ...lead,
    s.words ? `寫下 ${s.words.toLocaleString('zh-TW')} 字` : '',
    s.photos ? `${s.photos} 張照片` : '',
    s.themeMinutes ? `主題時間 ${formatMinutes(s.themeMinutes)}` : '',
    s.toeflMinutes ? `托福 ${formatMinutes(s.toeflMinutes)}` : '',
  ].filter(Boolean)
  return facts.length ? <p className="mt-3 text-sm text-muted">{facts.join(' · ')}</p> : null
}

export function Figure({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <figure className="min-w-0">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h3 className="text-sm font-medium text-ink-strong">{title}</h3>
        {note && <span className="text-xs text-muted">{note}</span>}
      </figcaption>
      <div className="mt-3">{children}</div>
    </figure>
  )
}

export type RateRow = { id: number; name: string; mark: number; ticks: number; share: number | null }

/** Each habit's completion against its weekly target, as a meter. */
export function HabitRates({ rows }: { rows: RateRow[] }) {
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const pct = r.share != null ? Math.round(r.share * 100) : null
        return (
          <li key={r.id} className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-ink">
              <HabitMark index={r.mark} on />
              <span className="truncate">{r.name}</span>
            </span>
            <span
              role="meter"
              aria-label={r.name}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, pct ?? 0)}
              aria-valuetext={pct != null ? `${pct}%，${r.ticks} 次` : `${r.ticks} 次`}
              className="h-2 overflow-hidden rounded-full bg-accent-soft"
            >
              <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
            </span>
            <span className="text-right tabular-nums">
              <span className="font-semibold text-ink-strong">{pct != null ? `${pct}%` : '—'}</span>
              <span className="ml-1.5 text-xs text-muted">{r.ticks} 次</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
