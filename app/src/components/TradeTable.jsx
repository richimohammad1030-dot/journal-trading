import { CLOSE_LABEL, SOURCE_LABEL, TAGS, session } from '../lib/stats'
import { duration, fmtDate, fmtTime, money, num, pct, pnlColor } from '../lib/format'
import TradeRow from './TradeRow'

export const price = (v) => (v == null || v === '' ? '–' : num(+v, +v >= 1000 ? 2 : +v >= 20 ? 3 : 5))
export const catatan = (tags = []) => tags.filter((k) => TAGS[k].tone === 'down' || TAGS[k].tone === 'warn')
const biaya = (t) => +(t.commission || 0) + +(t.swap || 0) + +(t.fee || 0)
const tr = (v, d = 1) => (v == null ? '–' : `${v > 0 ? '+' : ''}${num(+v, d)}`)
const waktu = (iso) => `${fmtDate(iso)} ${fmtTime(iso)}`

/** Semua kolom trade: [judul, isi, nilai untuk mengurutkan, rata kanan?, keterangan] */
const KOLOM = {
  tutup: ['Ditutup', (t) => <span className="text-muted">{waktu(t.close_time)}</span>, (t) => +new Date(t.close_time)],
  buka: ['Dibuka', (t) => <span className="text-muted">{waktu(t.open_time)}</span>, (t) => +new Date(t.open_time)],
  pair: ['Pair', (t, x) => <button className="font-semibold" onClick={(e) => { e.stopPropagation(); x.onOpen(t, x.list) }}>{t.symbol}</button>, (t) => t.symbol],
  arah: ['Arah', (t) => (t.direction === 'buy' ? 'Buy' : 'Sell'), (t) => t.direction],
  lot: ['Lot', (t) => num(+t.volume, 2), (t) => +t.volume, 1],
  masuk: ['Masuk', (t) => price(t.open_price), (t) => +t.open_price, 1, 'Harga masuk'],
  keluar: ['Keluar', (t) => price(t.close_price), (t) => +t.close_price, 1, 'Harga keluar'],
  sl: ['SL', (t) => (t.sl ? <span className="text-muted">{price(t.sl)}</span> : <span className="text-warn">Tidak ada</span>), (t) => +t.sl || 0, 1, 'Stop loss pertama'],
  tp: ['TP', (t) => <span className="text-muted">{t.tp ? price(t.tp) : '–'}</span>, (t) => +t.tp || 0, 1, 'Take profit'],
  lama: ['Lama', (t) => <span className="text-muted">{duration(t.duration_sec)}</span>, (t) => t.duration_sec, 1, 'Lama posisi terbuka'],
  sesi: ['Sesi', (t) => <span className="text-muted">{session(t.open_time)}</span>, (t) => session(t.open_time)],
  akhir: ['Penutupan', (t) => <span className="text-muted">{(CLOSE_LABEL[t.close_reason] || '–').replace('Ditutup ', '').replace(/^m/, 'M').replace(/^b/, 'B')}</span>, (t) => t.close_reason],
  sumber: ['Sumber', (t) => <span className="text-muted">{SOURCE_LABEL[t.source] || t.source}</span>, (t) => t.source],
  pips: ['Pips', (t) => tr(t.pips), (t) => t.pips ?? -1e9, 1],
  risiko: ['Risiko', (t, x) => <span className="text-muted">{t.risk_amount ? money(+t.risk_amount, x.cur) : '–'}</span>, (t) => +t.risk_amount || 0, 1, 'Nominal bila kena SL'],
  mae: ['MAE', (t) => <span className="text-muted">{t.mae_r != null ? `${num(+t.mae_r, 1)}R` : t.mae_pips != null ? `${num(+t.mae_pips, 0)}p` : '–'}</span>, (t) => +(t.mae_r ?? 0), 1, 'Pergerakan terjauh melawan posisi'],
  mfe: ['MFE', (t) => <span className="text-muted">{t.mfe_r != null ? `${num(+t.mfe_r, 1)}R` : t.mfe_pips != null ? `${num(+t.mfe_pips, 0)}p` : '–'}</span>, (t) => +(t.mfe_r ?? 0), 1, 'Pergerakan terjauh mendukung posisi'],
  efis: ['Efis.', (t) => <span className="text-muted">{t.net_pnl > 0 && t.exit_efficiency != null ? pct(Math.min(1, +t.exit_efficiency), 0) : '–'}</span>, (t) => (t.net_pnl > 0 ? +(t.exit_efficiency ?? 0) : -1), 1, 'Efisiensi exit: bagian gerakan yang diambil'],
  biaya: ['Biaya', (t, x) => <span className="text-muted">{money(biaya(t), x.cur, { sign: true })}</span>, biaya, 1, 'Komisi, swap, dan funding'],
  tag: ['Catatan', (t, x) => { const b = catatan(x.tags.get(t.position_id)); return b.length ? <span className="text-warn" title={b.map((k) => TAGS[k].label).join(', ')}>{TAGS[b[0]].label}{b.length > 1 ? ` +${b.length - 1}` : ''}</span> : <span className="text-faint">Sesuai aturan</span> }, (t, x) => catatan(x.tags.get(t.position_id)).length],
  r: ['R', (t) => <span className={pnlColor(t.r_multiple)}>{tr(t.r_multiple)}</span>, (t) => t.r_multiple ?? -1e9, 1, 'Hasil dibagi risiko'],
  hasil: ['Hasil', (t, x) => <span className={`font-semibold ${pnlColor(t.net_pnl)}`}>{money(+t.net_pnl, x.cur, { sign: true })}</span>, (t) => +t.net_pnl, 1],
  tiket: ['Tiket', (t) => <span className="text-faint">{String(t.position_id)}</span>, (t) => +t.position_id, 1],
}
export const SET = {
  ringkasan: ['tutup', 'pair', 'arah', 'lot', 'masuk', 'keluar', 'sl', 'tp', 'lama', 'akhir', 'tag', 'mfe', 'r', 'hasil'],
  ringkas: ['tutup', 'pair', 'arah', 'lot', 'masuk', 'keluar', 'sl', 'tp', 'lama', 'sesi', 'akhir', 'tag', 'r', 'hasil'],
  lengkap: ['tutup', 'pair', 'arah', 'lot', 'hasil', 'r', 'masuk', 'keluar', 'sl', 'tp', 'pips', 'akhir', 'lama', 'tag', 'sesi', 'risiko', 'mae', 'mfe', 'efis', 'biaya', 'sumber', 'buka', 'tiket'],
}
export const nilai = (id, t, x) => KOLOM[id][2](t, x)

/** Daftar trade: tabel di layar lebar (judul kolom bisa diklik untuk mengurutkan), baris ringkas di HP. */
export default function TradeTable({ list, cur, tags, onOpen, set = 'ringkas', sort, onSort }) {
  const kol = SET[set], x = { cur, tags, onOpen, list }
  return (
    <>
      <div className="hidden md:block overflow-x-auto scroll-thin">
        <table className="padat">
          <thead><tr>{kol.map((id) => {
            const [h, , , kanan, ket] = KOLOM[id], on = sort?.[0] === id
            return <th key={id} title={ket} aria-sort={on ? (sort[1] > 0 ? 'ascending' : 'descending') : undefined} className={kanan ? 'r' : ''}>{onSort ? <button onClick={() => onSort(id)} className={on ? '!text-ink font-semibold' : ''}>{h}{on ? (sort[1] > 0 ? ' ↑' : ' ↓') : ''}</button> : h}</th>
          })}</tr></thead>
          <tbody>
            {list.map((t) => (
              <tr key={`${t.account_id}-${t.position_id}`} className="klik" onClick={() => onOpen(t, list)}>
                {kol.map((id) => <td key={id} className={KOLOM[id][3] ? 'r' : ''}>{KOLOM[id][1](t, x)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="md:hidden divide-y divide-line">
        {list.map((t) => <TradeRow key={`${t.account_id}-${t.position_id}`} t={t} cur={cur} tags={tags.get(t.position_id)} onOpen={(y) => onOpen(y, list)} />)}
      </div>
    </>
  )
}
