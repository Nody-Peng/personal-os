import type { HabitItem } from '@/lib/habits'
import { currentStreak, habitRates, percent, periodStats, type StatDay } from '@/lib/journalStats'
import { EnergyLine } from './EnergyLine'
import { MonthColumns } from './MonthColumns'
import { Figure, HabitRates, PeriodFacts, PeriodTiles } from './PeriodSummary'

/**
 * A year's numbers: headline tiles, recorded days and mean energy per month,
 * and how each habit kept up. `days` run from 1 January to the year's end or
 * today, whichever comes first.
 */
export function YearStats({ year, days, habits, today }: { year: number; days: StatDay[]; habits: HabitItem[]; today: string }) {
  if (!days.length) return <p className="text-sm text-muted">這一年還沒開始。</p>

  const s = periodStats(days)
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`
    const monthDays = days.filter((d) => d.day.startsWith(month))
    return { no: i + 1, stats: monthDays.length ? periodStats(monthDays) : null }
  })
  const streak = today.startsWith(String(year)) ? currentStreak(days) : 0
  const rates = habitRates(habits, days)

  return (
    <>
      <PeriodTiles stats={s} />
      <PeriodFacts stats={s} lead={streak > 1 ? [`目前連續 ${streak} 天`] : []} />
      <div className="mt-6 grid gap-x-10 gap-y-8 md:grid-cols-2">
        <Figure title="每月有紀錄的天數">
          <MonthColumns
            title="每月有紀錄的天數"
            max={31}
            columns={months.map(({ no, stats: m }) => ({
              label: `${no}月`,
              short: String(no),
              value: m ? m.recorded : null,
              tip: m
                ? {
                    value: `${m.recorded} 天`,
                    label: `${no} 月有紀錄（共 ${m.days} 天）`,
                    detail: [
                      m.importantTotal ? `Important ${percent(m.importantDone, m.importantTotal)}%` : '',
                      m.energyAvg != null ? `平均精力 ${m.energyAvg.toFixed(1)}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  }
                : { value: '—', label: `${no} 月還沒到` },
            }))}
          />
        </Figure>
        {s.energyDays > 0 && (
          <Figure title="每月平均精力">
            <EnergyLine
              title="每月平均精力"
              average={s.energyAvg}
              points={months.map(({ no, stats: m }) => ({
                label: `${no}月`,
                short: String(no),
                value: m?.energyAvg ?? null,
                tip: {
                  value: m?.energyAvg != null ? m.energyAvg.toFixed(1) : '—',
                  label: m ? `${no} 月 · ${m.energyAvg != null ? `平均精力（${m.energyDays} 天）` : '沒有記錄精力'}` : `${no} 月還沒到`,
                },
              }))}
            />
          </Figure>
        )}
        {habits.length > 0 && (
          <Figure title="習慣達成率" note="對照每週目標，從加入那天算起">
            <HabitRates
              rows={habits.map((h, i) => ({ id: h.id, name: h.name, mark: i, ticks: rates[i].ticks, share: rates[i].share }))}
            />
          </Figure>
        )}
      </div>
    </>
  )
}
