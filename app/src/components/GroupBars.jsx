import { money, pct, pnlColor } from '../lib/format'

/** Tabel perbandingan padat: satu baris per kelompok, dengan batang dua arah dari garis nol. */
export default function GroupBars({ title, rows, cur, onPick, active, action }) {
  const max = Math.max(1e-9, ...rows.map((r) => Math.abs(r.net || 0)))
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-0.5 min-h-[34px]"><h2 className="judul">{title}</h2>{action}</div>
      <table className="padat">
        <thead><tr><th>Nama</th><th className="r">Trade</th><th className="r">Win</th><th className="w-[26%]"></th><th className="r">Hasil</th></tr></thead>
        <tbody>
          {rows.map((r) => {
            const w = (Math.abs(r.net || 0) / max) * 50, klik = onPick && r.n
            return (
              <tr key={r.key} className={`${klik ? 'klik' : ''} ${r.n ? '' : 'opacity-50'}`} onClick={klik ? () => onPick(r.id ?? r.key) : undefined}>
                <td className="max-w-0 w-[34%] truncate font-medium" title={r.key}>{klik ? <button aria-pressed={active === r.id} className={`truncate max-w-full ${active && active === r.id ? 'text-accent font-semibold' : ''}`}>{r.key}</button> : r.key}</td>
                <td className="r text-muted">{r.n}</td>
                <td className="r text-muted">{r.n ? pct(r.winRate, 0) : '–'}</td>
                <td><span className="dua-arah block">{r.n > 0 && <i className={r.net >= 0 ? 'naik' : 'turun'} style={{ width: `${Math.max(1, w)}%` }} />}</span></td>
                <td className={`r font-semibold ${Math.abs(r.net || 0) < 0.005 ? 'text-muted' : pnlColor(r.net)}`}>{r.n ? money(r.net, cur, { sign: true }) : '–'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}
