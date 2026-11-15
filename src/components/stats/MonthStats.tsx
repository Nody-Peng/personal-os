import { addDays, daysInMonth, formatDayLong } from '@/lib/day'
import type { HabitItem } from '@/lib/habits'
import { habitRates, periodStats, type StatDay } from '@/lib/journalStats'
import { EnergyLine } from './EnergyLine'
import { HabitTracker } from './HabitTracker'
import { Figure, PeriodFacts, PeriodTiles } from './PeriodSummary'

const LABELLED_DAYS = [1, 8, 15, 22, 29]

/**
 * A month's numbers, habit tracker and energy curve. `days` run from the
 * 1st to the month's end or today, whichever comes first.
 */
export function MonthStats({ month, days, habits, today }: { month: string; days: StatDay[]; habits: HabitItem[]; today: string }) {
  if (!days.length) return <p className="text-sm text-muted">這個月還沒開始。</p>

  const s = periodStats(days)
  const all = Array.from({ length: daysInMonth(month) }, (_, i) => addDays(`${month}-01`, i))
  const dayOf = new Map(days.map((d) => [d.day, d]))
  const rates = habitRates(habits, days)

  return (
    <>
      <PeriodTiles stats={s} />
      <PeriodFacts stats={s} />
      <div className="mt-6 space-y-8">
        {habits.length > 0 && (
          <Figure title="習慣追蹤" note="完成 / 目標天數（依每週目標換算）">
            <HabitTracker
              days={all.map((day) => ({ label: String(Number(day.slice(8))), long: formatDayLong(day), today: day === today }))}
              rows={habits.map((h, i) => ({
                id: h.id,
                name: h.name,
                mark: i,
                cells: all.map((day) => {
                  const d = dayOf.get(day)
                  return d ? d.habits.includes(h.id) : null
                }),
                count: rates[i].ticks,
                target: rates[i].expected > 0 ? Math.round(rates[i].expected) : null,
              }))}
            />
          </Figure>
        )}
        {s.energyDays > 0 && (
          <Figure title="精力曲線" note={`${s.energyDays} 天有記錄精力`}>
            <EnergyLine
              title="這個月每天的精力"
              points={all.map((day) => {
                const n = Number(day.slice(8))
                const d = dayOf.get(day)
                return {
                  label: LABELLED_DAYS.includes(n) ? String(n) : undefined,
                  value: d?.energy ?? null,
                  tip: {
                    value: d?.energy != null ? String(d.energy) : '—',
                    label: `${formatDayLong(day)} · ${d?.energy != null ? '精力' : d ? '沒有記錄精力' : '還沒到'}`,
                  },
                }
              })}
            />
          </Figure>
        )}
      </div>
    </>
  )
}
