import 'server-only'
import type { DailyLog } from '@/payload-types'
import { blocksToText, countWords, isBlankDocument } from './blocks'
import { isRecordedLog } from './dailyLog'
import type { HabitItem } from './habits'
import { daysOf } from './journalPrint'
import { countImages, type StatDay } from './journalStats'
import { getHabits, getLogsBetween, habitIdsOf } from './queries'
import type { Session } from './session'
import type { TaskStatus } from './tasks'

// Turns logs and IMPORTANT items into the per-day numbers that the month and
// year pages and the journal book count up (lib/journalStats.ts).

type StatTask = { status: TaskStatus; body?: unknown }

/** One day's numbers; `tasks` are that day's IMPORTANT items. */
export function statDayOf(day: string, log: DailyLog | undefined, tasks: StatTask[]): StatDay {
  const counted = tasks.filter((t) => t.status !== 'migrated')
  const note = log && !isBlankDocument(log.note) ? log.note : null
  return {
    day,
    recorded: log ? isRecordedLog(log) : false,
    energy: log?.energy ?? null,
    habits: habitIdsOf(log),
    toeflMinutes: log?.toeflMinutes ?? 0,
    themeMinutes: log?.themeMinutes ?? 0,
    tasksDone: counted.filter((t) => t.status === 'done').length,
    tasksTotal: counted.length,
    words: note ? countWords(blocksToText(note)).words : 0,
    photos: countImages(note) + tasks.reduce((n, t) => n + countImages(t.body), 0),
  }
}

/**
 * Every day from `from` to `to` (none when `to` is earlier), and the habits
 * to show for them: the active ones plus archived ones ticked in the range.
 */
export async function loadStatDays(session: Session, from: string, to: string): Promise<{ days: StatDay[]; habits: HabitItem[] }> {
  const allDays = daysOf(from, to)
  const [logs, important, everyHabit] = await Promise.all([
    allDays.length ? getLogsBetween(session, from, to) : [],
    allDays.length
      ? session.payload
          .find({
            collection: 'tasks',
            where: {
              and: [{ kind: { equals: 'important' } }, { day: { greater_than_equal: from } }, { day: { less_than_equal: to } }],
            },
            pagination: false,
            depth: 0,
            select: { status: true, day: true, body: true },
            user: session.user,
            overrideAccess: false,
          })
          .then((r) => r.docs)
      : [],
    getHabits(session, true),
  ])
  const logOf = new Map(logs.map((l) => [l.date, l]))
  const tasksOf = new Map<string, StatTask[]>()
  for (const t of important) {
    if (!t.day) continue
    const list = tasksOf.get(t.day) ?? []
    list.push(t)
    tasksOf.set(t.day, list)
  }
  const days = allDays.map((day) => statDayOf(day, logOf.get(day), tasksOf.get(day) ?? []))
  const ticked = new Set(days.flatMap((d) => d.habits))
  return { days, habits: everyHabit.filter((h) => h.active || ticked.has(h.id)) }
}
