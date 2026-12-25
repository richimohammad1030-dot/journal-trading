import { CLOSE_LABEL, SOURCE_LABEL, TAGS, session } from './stats'
import { dayKey, fmtTime } from './format'

/** Unduh daftar trade sebagai CSV (bisa dibuka di Excel atau Google Sheets). */
export function unduhCsv(trades, tags, accounts = []) {
  const nama = new Map(accounts.map((a) => [a.id, a.name]))
  const w = (iso) => `${dayKey(iso)} ${fmtTime(iso).replace('.', ':')}`
  const K = [['Tiket', (t) => t.position_id], ['Akun', (t) => nama.get(t.account_id) || ''], ['Dibuka (WIB)', (t) => w(t.open_time)], ['Ditutup (WIB)', (t) => w(t.close_time)], ['Pair', (t) => t.symbol], ['Arah', (t) => t.direction],
    ['Lot', (t) => t.volume], ['Harga masuk', (t) => t.open_price], ['Harga keluar', (t) => t.close_price], ['SL', (t) => t.sl], ['TP', (t) => t.tp], ['Durasi (menit)', (t) => Math.round(t.duration_sec / 60)],
    ['Sesi', (t) => session(t.open_time)], ['Penutupan', (t) => CLOSE_LABEL[t.close_reason] || ''], ['Sumber', (t) => SOURCE_LABEL[t.source] || t.source], ['Pips', (t) => t.pips],
    ['Profit kotor (USD)', (t) => +(+t.profit).toFixed(4)], ['Biaya (USD)', (t) => +(+(t.commission || 0) + +(t.swap || 0) + +(t.fee || 0)).toFixed(4)], ['Hasil bersih (USD)', (t) => +(+t.net_pnl).toFixed(4)],
    ['Risiko (USD)', (t) => t.risk_amount != null ? +(+t.risk_amount).toFixed(4) : ''], ['R', (t) => t.r_multiple], ['MAE (R)', (t) => t.mae_r], ['MFE (R)', (t) => t.mfe_r], ['Efisiensi exit', (t) => (t.net_pnl > 0 && t.exit_efficiency != null ? Math.min(1, +t.exit_efficiency) : '')],
    ['Catatan', (t) => (tags.get(t.position_id) || []).map((k) => TAGS[k].label).join('; ')]]
  const sel = (v) => { const x = v == null ? '' : String(v); return /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x }
  const isi = [K.map((k) => k[0]), ...trades.map((t) => K.map((k) => k[1](t)))].map((r) => r.map(sel).join(',')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff' + isi], { type: 'text/csv;charset=utf-8' })); a.download = `jurnal-trade-${dayKey(new Date().toISOString())}.csv`
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
