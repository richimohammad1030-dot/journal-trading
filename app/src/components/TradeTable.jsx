import { CLOSE_LABEL, TAGS } from '../lib/stats'
import { duration, fmtDate, fmtTime, money, num, pnlColor } from '../lib/format'
import TradeRow from './TradeRow'

export const price = (v) => (v == null ? '–' : num(+v, +v >= 1000 ? 2 : +v >= 20 ? 3 : 5))
export const catatan = (tags = []) => tags.filter((k) => TAGS[k].tone === 'down' || TAGS[k].tone === 'warn')

/** Daftar trade: tabel di layar lebar, baris ringkas di HP. */
export default function TradeTable({ list, cur, tags, onOpen, ringkas = false }) {
  const kol = ringkas ? ['Ditutup', 'Pair', 'Arah', 'Masuk', 'Keluar', 'Catatan', 'R', 'Hasil'] : ['Ditutup', 'Pair', 'Arah', 'Lot', 'Masuk', 'Keluar', 'Lama', 'Penutupan', 'Catatan', 'R', 'Hasil']
  const kanan = new Set(['Lot', 'Masuk', 'Keluar', 'Lama', 'R', 'Hasil'])
  return (
    <>
      <div className="hidden md:block overflow-x-auto scroll-thin">
        <table className="tabel w-full text-[13.5px]">
          <thead><tr className="border-b border-line text-faint text-[12.5px]">
            {kol.map((h) => <th key={h} className={`font-normal py-2 px-2 first:pl-5 last:pr-5 whitespace-nowrap ${kanan.has(h) ? 'text-right' : 'text-left'}`}>{h}</th>)}
          </tr></thead>
          <tbody>
            {list.map((t) => {
              const bad = catatan(tags.get(t.position_id))
              const isi = {
                Ditutup: <span className="text-muted num whitespace-nowrap">{fmtDate(t.close_time)} {fmtTime(t.close_time)}</span>,
                Pair: <button className="font-semibold" onClick={(e) => { e.stopPropagation(); onOpen(t, list) }}>{t.symbol}</button>,
                Arah: t.direction === 'buy' ? 'Buy' : 'Sell',
                Lot: num(+t.volume, 2), Masuk: price(t.open_price), Keluar: price(t.close_price), Lama: <span className="text-muted whitespace-nowrap">{duration(t.duration_sec)}</span>,
                Penutupan: <span className="text-muted whitespace-nowrap">{CLOSE_LABEL[t.close_reason] || '–'}</span>,
                Catatan: bad.length ? <span className="text-warn">{TAGS[bad[0]].label}{bad.length > 1 && <span className="text-faint"> +{bad.length - 1}</span>}</span> : <span className="text-faint">–</span>,
                R: <span className="text-muted">{t.r_multiple != null ? `${t.r_multiple > 0 ? '+' : t.r_multiple < 0 ? '−' : ''}${num(Math.abs(t.r_multiple), 1)}` : '–'}</span>,
                Hasil: <span className={`font-semibold ${pnlColor(t.net_pnl)}`}>{money(+t.net_pnl, cur, { sign: true })}</span>,
              }
              return (
                <tr key={t.position_id} onClick={() => onOpen(t, list)} className="border-b border-line/70 last:border-0 cursor-pointer hover:bg-raised/60">
                  {kol.map((h) => <td key={h} title={h === 'Catatan' ? bad.map((k) => TAGS[k].label).join(', ') : undefined} className={`py-2.5 px-2 first:pl-5 last:pr-5 ${kanan.has(h) ? 'text-right num whitespace-nowrap' : ''}`}>{isi[h]}</td>)}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="md:hidden divide-y divide-line">
        {list.map((t) => <TradeRow key={t.position_id} t={t} cur={cur} tags={tags.get(t.position_id)} onOpen={(x) => onOpen(x, list)} />)}
      </div>
    </>
  )
}
