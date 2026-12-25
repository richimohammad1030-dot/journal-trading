import { money, pct, pnlColor } from '../lib/format'

/** Baris perbandingan: nama, jumlah trade, batang dua arah dari garis nol, hasil. */
export default function GroupBars({ rows, cur, onPick, active }) {
  const max = Math.max(1e-9, ...rows.map((r) => Math.abs(r.net || 0)))
  return (
    <div className="divide-y divide-line/70">
      {rows.map((r) => {
        const El = onPick ? 'button' : 'div', w = (Math.abs(r.net || 0) / max) * 50
        return (
          <El key={r.key} onClick={onPick ? () => onPick(r.id) : undefined} disabled={onPick ? !r.n : undefined}
            className={`w-full grid grid-cols-[minmax(0,1.45fr)_minmax(48px,.8fr)_82px] items-center gap-3 py-2.5 text-left ${onPick && r.n ? 'hover:bg-raised/50' : ''} ${!r.n ? 'opacity-50' : ''}`}>
            <span className="min-w-0"><span className={`block text-[14px] truncate ${active === r.id && active ? 'text-accent font-semibold' : 'font-medium'}`}>{r.key}</span>
              <span className="block tabel text-[12.5px] text-faint num whitespace-nowrap">{r.n ? `${r.n} trade, menang ${pct(r.winRate, 0)}` : 'Belum ada trade'}</span></span>
            <span className="dua-arah block">{r.n > 0 && <i className={r.net >= 0 ? 'naik' : 'turun'} style={{ width: `${Math.max(1, w)}%` }} />}</span>
            <span className={`num text-right text-[14px] font-semibold ${Math.abs(r.net || 0) < 0.005 ? 'text-muted' : pnlColor(r.net)}`}>{r.n ? money(r.net, cur, { sign: true }) : '–'}</span>
          </El>
        )
      })}
    </div>
  )
}
