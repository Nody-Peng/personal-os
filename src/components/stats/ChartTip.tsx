/** What a chart shows for the point under the pointer: the number first, then what it is. */
export type Tip = { value: string; label: string; detail?: string }

/**
 * A tooltip above the mark at `x`, `y` of a chart `width` wide, or, near the
 * top, below it (from `yBelow`, the mark's bottom edge).
 */
export function ChartTip({ tip, x, y, yBelow = y, width }: { tip: Tip; x: number; y: number; yBelow?: number; width: number }) {
  const below = y < 64
  return (
    <div
      className="pointer-events-none absolute z-10 w-max max-w-56 rounded-lg border border-line bg-surface px-3 py-2 shadow-[0_4px_16px_rgba(17,17,17,0.06)]"
      style={{
        left: Math.min(Math.max(x, 72), Math.max(72, width - 72)),
        top: below ? yBelow : y,
        transform: below ? 'translate(-50%, 14px)' : 'translate(-50%, calc(-100% - 14px))',
      }}
    >
      <p className="font-semibold text-ink-strong">{tip.value}</p>
      <p className="text-xs text-muted">{tip.label}</p>
      {tip.detail && <p className="mt-0.5 text-xs text-muted">{tip.detail}</p>}
    </div>
  )
}

/**
 * The chart's numbers as a table for screen readers. The wrapper is the
 * sr-only box: a table ignores `width: 1px` and would widen the page.
 */
export function ChartTable({ caption, rows }: { caption: string; rows: Tip[] }) {
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <th scope="row">{r.label}</th>
              <td>
                {r.value}
                {r.detail ? `（${r.detail}）` : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
