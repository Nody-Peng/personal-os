// Numbers for the month and year pages (components/stats) and the journal
// book's month openers and closing summary (components/journalPrint).
// Pure, so tests can check them.

import type { HabitItem } from './habits'

/** What the stats need from a day (`statDayOf` in journalStatDays.ts fills it in). */
export type StatDay = {
  day: string
  recorded: boolean
  energy: number | null
  habits: number[]
  toeflMinutes: number
  themeMinutes: number
  /** IMPORTANT items of the day, migrated ones left out. */
  tasksDone: number
  tasksTotal: number
  words: number
  photos: number
}

export type PeriodStats = {
  days: number
  recorded: number
  /** Most recorded days in a row. */
  longestStreak: number
  importantDone: number
  importantTotal: number
  toeflMinutes: number
  themeMinutes: number
  /** Mean of the days that have an energy score; null when none do. */
  energyAvg: number | null
  energyDays: number
  /** Ticks per habit id. */
  habitTicks: Record<number, number>
  words: number
  photos: number
}

/** Days must be consecutive calendar days, in order. */
export function periodStats(days: StatDay[]): PeriodStats {
  const stats: PeriodStats = {
    days: days.length,
    recorded: 0,
    longestStreak: 0,
    importantDone: 0,
    importantTotal: 0,
    toeflMinutes: 0,
    themeMinutes: 0,
    energyAvg: null,
    energyDays: 0,
    habitTicks: {},
    words: 0,
    photos: 0,
  }
  let run = 0
  let energySum = 0
  for (const d of days) {
    if (d.recorded) {
      stats.recorded++
      run++
      stats.longestStreak = Math.max(stats.longestStreak, run)
    } else {
      run = 0
    }
    stats.importantDone += d.tasksDone
    stats.importantTotal += d.tasksTotal
    stats.toeflMinutes += d.toeflMinutes
    stats.themeMinutes += d.themeMinutes
    if (d.energy != null) {
      energySum += d.energy
      stats.energyDays++
    }
    for (const id of d.habits) stats.habitTicks[id] = (stats.habitTicks[id] ?? 0) + 1
    stats.words += d.words
    stats.photos += d.photos
  }
  if (stats.energyDays) stats.energyAvg = energySum / stats.energyDays
  return stats
}

/**
 * Recorded days in a row that end on the last day. A last day that isn't
 * recorded (today, not written yet) doesn't break the run.
 */
export function currentStreak(days: StatDay[]): number {
  let i = days.length - 1
  if (i >= 0 && !days[i].recorded) i--
  let run = 0
  while (i >= 0 && days[i].recorded) {
    run++
    i--
  }
  return run
}

export type HabitRate = {
  id: number
  ticks: number
  /** Ticks the weekly target asks for over the days the habit existed. */
  expected: number
  /** ticks / expected; null when the habit had no days in the period. */
  share: number | null
}

/**
 * How often each habit was done against its weekly target. A habit counts
 * from the day it was added (or its first tick, if earlier); an archived one
 * up to its last tick, since it stopped being asked for after that.
 */
export function habitRates(habits: Pick<HabitItem, 'id' | 'weeklyTarget' | 'active' | 'since'>[], days: StatDay[]): HabitRate[] {
  return habits.map((h) => {
    let first = -1
    let last = -1
    let ticks = 0
    days.forEach((d, i) => {
      const ticked = d.habits.includes(h.id)
      if (first < 0 && (ticked || d.day >= h.since)) first = i
      if (ticked) {
        ticks++
        last = i
      }
    })
    const end = h.active ? days.length - 1 : last
    const span = first < 0 || end < first ? 0 : end - first + 1
    const expected = (span / 7) * h.weeklyTarget
    return { id: h.id, ticks, expected, share: expected > 0 ? ticks / expected : null }
  })
}

/** "12.5 小時" or "45 分鐘". */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} 分鐘`
  const hours = Math.round((minutes / 60) * 10) / 10
  return `${hours} 小時`
}

export const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)

type Loose = { type?: unknown; children?: unknown }

/** Picture blocks in a document, nested ones included. */
export function countImages(blocks: unknown): number {
  if (!Array.isArray(blocks)) return 0
  let n = 0
  for (const b of blocks) {
    if (!b || typeof b !== 'object') continue
    const block = b as Loose
    if (block.type === 'image') n++
    n += countImages(block.children)
  }
  return n
}
