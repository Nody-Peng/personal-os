import { describe, expect, it } from 'vitest'
import { MAX_BOOK_DAYS, bookQuery, daysOf, parseBookOptions } from '@/lib/journalPrint'
import { statDayOf } from '@/lib/journalStatDays'
import { countImages, currentStreak, formatMinutes, habitRates, periodStats, type StatDay } from '@/lib/journalStats'
import type { DailyLog } from '@/payload-types'

const day = (date: string, patch: Partial<StatDay> = {}): StatDay => ({
  day: date,
  recorded: false,
  energy: null,
  habits: [],
  toeflMinutes: 0,
  themeMinutes: 0,
  tasksDone: 0,
  tasksTotal: 0,
  words: 0,
  photos: 0,
  ...patch,
})

describe('parseBookOptions', () => {
  it('reads what bookQuery writes', () => {
    const options = {
      from: '2026-01-01',
      to: '2026-06-30',
      title: '我的 2026',
      subtitle: '上半年',
      paper: 'dots',
      tone: 'white',
      size: 'a4',
      font: 'wenkai',
      blankDays: false,
      weekPages: true,
    } as const
    expect(parseBookOptions(Object.fromEntries(new URLSearchParams(bookQuery(options))))).toEqual(options)
  })

  it('needs real dates in order', () => {
    expect(parseBookOptions({ from: '2026-02-30', to: '2026-03-01' })).toBeNull()
    expect(parseBookOptions({ from: '2026-03-02', to: '2026-03-01' })).toBeNull()
    expect(parseBookOptions({ to: '2026-03-01' })).toBeNull()
  })

  it('falls back to the defaults for unknown choices and trims the title', () => {
    const o = parseBookOptions({ from: '2026-01-01', to: '2026-01-31', paper: 'grid', size: 'b5', font: 'comic', title: `  ${'長'.repeat(80)}  ` })
    expect(o).toMatchObject({ paper: 'lined', tone: 'cream', size: 'a5', font: 'iansui', blankDays: true, weekPages: true })
    expect(o?.title).toHaveLength(40)
  })

  it('cuts a range longer than a year and a day', () => {
    const o = parseBookOptions({ from: '2026-01-01', to: '2028-01-01' })
    expect(daysOf(o!.from, o!.to)).toHaveLength(MAX_BOOK_DAYS)
  })
})

describe('periodStats', () => {
  it('adds up a period and finds the longest run of recorded days', () => {
    const s = periodStats([
      day('2026-03-01', { recorded: true, energy: 4, habits: [1, 2], toeflMinutes: 30, tasksDone: 1, tasksTotal: 2, words: 10, photos: 1 }),
      day('2026-03-02', { recorded: true, energy: 2, habits: [1] }),
      day('2026-03-03'),
      day('2026-03-04', { recorded: true, themeMinutes: 20, tasksDone: 1, tasksTotal: 1 }),
    ])
    expect(s).toMatchObject({
      days: 4,
      recorded: 3,
      longestStreak: 2,
      importantDone: 2,
      importantTotal: 3,
      toeflMinutes: 30,
      themeMinutes: 20,
      energyAvg: 3,
      energyDays: 2,
      habitTicks: { 1: 2, 2: 1 },
      words: 10,
      photos: 1,
    })
  })

  it('has no average energy without scores', () => {
    expect(periodStats([day('2026-03-01')]).energyAvg).toBeNull()
  })
})

describe('currentStreak', () => {
  it('counts the run that ends on the last day, letting an unwritten today pass', () => {
    const run = [day('2026-03-01', { recorded: true }), day('2026-03-02'), day('2026-03-03', { recorded: true }), day('2026-03-04', { recorded: true })]
    expect(currentStreak(run)).toBe(2)
    expect(currentStreak([...run, day('2026-03-05')])).toBe(2)
    expect(currentStreak([...run, day('2026-03-05'), day('2026-03-06')])).toBe(0)
    expect(currentStreak([])).toBe(0)
  })
})

describe('habitRates', () => {
  const fortnight = Array.from({ length: 14 }, (_, i) => day(`2026-03-${String(i + 1).padStart(2, '0')}`))
  const tick = (days: StatDay[], id: number, dates: number[]) => days.map((d, i) => (dates.includes(i + 1) ? { ...d, habits: [...d.habits, id] } : d))

  it('measures ticks against the weekly target from the day the habit was added', () => {
    const days = tick(fortnight, 1, [1, 3, 5, 8, 10, 12])
    const [whole] = habitRates([{ id: 1, weeklyTarget: 3, active: true, since: '2026-01-01' }], days)
    expect(whole).toEqual({ id: 1, ticks: 6, expected: 6, share: 1 })
    // Added on the 8th: one week of 3.
    const [late] = habitRates([{ id: 1, weeklyTarget: 3, active: true, since: '2026-03-08' }], tick(fortnight, 1, [8, 10, 12]))
    expect(late).toMatchObject({ ticks: 3, expected: 3, share: 1 })
    // A tick before the habit was added starts the count there instead.
    expect(habitRates([{ id: 1, weeklyTarget: 7, active: true, since: '2026-03-08' }], tick(fortnight, 1, [1]))[0].expected).toBe(14)
  })

  it('stops counting an archived habit after its last tick, and has no rate before it existed', () => {
    const days = tick(fortnight, 1, [1, 7])
    expect(habitRates([{ id: 1, weeklyTarget: 7, active: false, since: '2026-01-01' }], days)[0]).toMatchObject({ ticks: 2, expected: 7, share: 2 / 7 })
    expect(habitRates([{ id: 3, weeklyTarget: 7, active: true, since: '2026-04-01' }], days)[0]).toMatchObject({ ticks: 0, expected: 0, share: null })
  })
})

describe('statDayOf', () => {
  const log = (patch: Partial<DailyLog>) => ({ id: 1, date: '2026-03-01', updatedAt: '', createdAt: '', ...patch }) as DailyLog
  const text = (t: string) => [{ type: 'paragraph', content: [{ type: 'text', text: t, styles: {} }] }]

  it('reads a log and the IMPORTANT items of the day, leaving migrated ones out', () => {
    const d = statDayOf('2026-03-01', log({ energy: 4, habitsDone: [2], note: [...text('今天 good day'), { type: 'image' }] }), [
      { status: 'done', body: [{ type: 'image' }] },
      { status: 'todo' },
      { status: 'migrated' },
    ])
    expect(d).toEqual({
      day: '2026-03-01',
      recorded: true,
      energy: 4,
      habits: [2],
      toeflMinutes: 0,
      themeMinutes: 0,
      tasksDone: 1,
      tasksTotal: 2,
      words: 4,
      photos: 2,
    })
  })

  it('treats a missing or empty log as not recorded', () => {
    expect(statDayOf('2026-03-02', undefined, [])).toMatchObject({ recorded: false, energy: null, habits: [], words: 0 })
    expect(statDayOf('2026-03-02', log({ note: text('') }), []).recorded).toBe(false)
  })
})

describe('helpers', () => {
  it('formats minutes and hours', () => {
    expect(formatMinutes(45)).toBe('45 分鐘')
    expect(formatMinutes(750)).toBe('12.5 小時')
  })

  it('counts pictures in nested blocks', () => {
    expect(countImages([{ type: 'image' }, { type: 'paragraph', children: [{ type: 'image' }, { type: 'image' }] }])).toBe(3)
    expect(countImages(null)).toBe(0)
  })
})
