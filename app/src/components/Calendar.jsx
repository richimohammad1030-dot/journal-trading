import { isSamar, money, pnlColor } from '../lib/format'

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const pad = (n) => String(n).padStart(2, '0')
const short = (v) => {
  if (isSamar()) return '•••'
  const a = Math.abs(v)
  const s = a >= 10000 ? (a / 1000).toFixed(0) + 'k' : a >= 1000 ? (a / 1000).toFixed(1) + 'k' : a >= 100 ? a.toFixed(0) : a >= 10 ? a.toFixed(1) : a.toFixed(2)
  return (a < 0.005 ? '' : v < 0 ? '−' : '+') + s
}
const bulat = (v) => (Math.abs(v) >= 10 && Math.abs(v) < 1000 ? (v < 0 ? '−' : '+') + Math.round(Math.abs(v)) : short(v))

export default function Calendar({ year, month, daily, cur, selected, onSelect, onMonth, ringkas = false }) {
  const first = new Date(Date.UTC(year, month, 1))
  const lead = (first.getUTCDay() + 6) % 7 // Senin = 0
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  while (cells.length % 7) cells.push(null)
  const weeks = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  const key = (d) => `${year}-${pad(month + 1)}-${pad(d)}`
  const monthDays = Array.from({ length: days }, (_, i) => daily.get(key(i + 1))).filter(Boolean)
  const maxAbs = Math.max(0.01, ...monthDays.map((d) => Math.abs(d.pnl)))
  const total = monthDays.reduce((s, d) => s + d.pnl, 0)
  const greenDays = monthDays.filter((d) => d.pnl > 0).length
  const todayKey = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)

  const shade = (pnl) => {
    const a = 0.1 + 0.36 * Math.min(1, Math.abs(pnl) / maxAbs)
    return { background: `color-mix(in oklab, ${pnl >= 0 ? 'var(--up)' : 'var(--down)'} ${Math.round(a * 100)}%, transparent)` }
  }

  const kolom = ringkas ? 'grid-cols-7' : 'grid-cols-[repeat(7,minmax(0,1fr))_minmax(0,1.15fr)]'
  return (
    <div>
      <div className="flex items-center justify-between mb-2 gap-2">
        <button className="w-8 h-8 rounded-lg border border-line hover:bg-raised text-muted shrink-0" onClick={() => onMonth(-1)} aria-label="Bulan sebelumnya">‹</button>
        <div className="text-center">
          <div className="judul">{MONTHS[month]} {year}</div>
          <div className="text-[12.5px] text-muted">
            <span className={`num ${pnlColor(total)}`}>{cur ? money(total, cur, { sign: true }) : `${total >= 0 ? '+' : '−'}${Math.abs(total).toFixed(2)}% modal`}</span>, {greenDays} dari {monthDays.length} hari untung
          </div>
        </div>
        <button className="w-8 h-8 rounded-lg border border-line hover:bg-raised text-muted shrink-0" onClick={() => onMonth(1)} aria-label="Bulan berikutnya">›</button>
      </div>

      <div className={`grid ${kolom} gap-1 text-[12px] text-faint mb-1 text-center`}>
        {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => <div key={d}>{d}</div>)}
        {!ringkas && <div>Sepekan</div>}
      </div>
      <div className="space-y-1">
        {weeks.map((w, wi) => {
          const wk = w.filter(Boolean).map((d) => daily.get(key(d))).filter(Boolean)
          const wPnl = wk.reduce((s, d) => s + d.pnl, 0)
          const wN = wk.reduce((s, d) => s + d.n, 0)
          return (
            <div key={wi} className={`grid ${kolom} gap-1`}>
              {w.map((d, i) => {
                if (!d) return <div key={i} />
                const k = key(d), v = daily.get(k)
                const sel = selected === k
                return (
                  <button
                    key={i} onClick={() => onSelect(sel ? null : k)}
                    className={`${ringkas ? 'h-[42px]' : 'aspect-square md:aspect-auto md:h-[74px]'} rounded-md p-1 flex flex-col justify-between text-left transition ring-inset ${sel ? 'ring-2 ring-ink' : ''} ${v ? '' : 'bg-raised/40'} ${k === todayKey ? 'outline outline-1 outline-muted/60' : ''}`}
                    style={v ? shade(v.pnl) : undefined}
                  >
                    <span className={`text-[11px] leading-none ${v ? 'text-ink/80' : 'text-faint'}`}>{d}</span>
                    {v && (
                      <span className="leading-none">
                        <span className={`num block text-[11px] ${ringkas ? '' : 'sm:text-[13px]'} font-semibold text-ink whitespace-nowrap`} style={{ fontStretch: ringkas ? '92%' : undefined }}>{ringkas ? short(v.pnl) : <><span className="sm:hidden" style={{ fontStretch: '86%' }}>{bulat(v.pnl)}</span><span className="hidden sm:inline">{short(v.pnl)}</span></>}</span>
                        {!ringkas && <span className="hidden sm:block text-[11.5px] text-ink/75 mt-1">{v.n} trade</span>}
                      </span>
                    )}
                  </button>
                )
              })}
              {!ringkas && <div className="rounded-md border border-line p-1 flex flex-col justify-center items-end">
                {wN ? <>
                  <span className={`num text-[11px] sm:text-[13px] font-semibold ${pnlColor(wPnl)}`}>{short(wPnl)}</span>
                  <span className="text-[11px] text-faint">{wN}<span className="hidden sm:inline"> trade</span></span>
                </> : <span className="text-[12px] text-faint">–</span>}
              </div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
