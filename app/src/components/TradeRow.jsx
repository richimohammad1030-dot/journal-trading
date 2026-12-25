import { CLOSE_LABEL, TAGS } from '../lib/stats'
import { fmtDate, fmtTime, duration, num } from '../lib/format'
import { Pnl } from './ui'

const harga = (v) => num(+v, +v >= 1000 ? 2 : +v >= 20 ? 3 : 5)

export default function TradeRow({ t, cur, tags = [], onOpen }) {
  const bad = tags.filter((k) => TAGS[k].tone === 'down' || TAGS[k].tone === 'warn')
  return (
    <button onClick={() => onOpen(t)} className="w-full flex items-start justify-between gap-3 px-3.5 py-2 text-left hover:bg-raised/60 active:bg-raised">
      <div className="min-w-0 tabel text-[12.5px]">
        <div className="text-[14px]"><span className="font-semibold">{t.symbol}</span> <span className="text-muted text-[12.5px]">{t.direction === 'buy' ? 'Buy' : 'Sell'} {num(t.volume, 2)}</span></div>
        <div className="text-muted num truncate">{t.open_price != null && <>{harga(t.open_price)} ke {harga(t.close_price)}</>}{t.sl ? `, SL ${harga(t.sl)}` : ''}</div>
        <div className="text-faint num truncate">{fmtDate(t.close_time)} {fmtTime(t.close_time)}, {duration(t.duration_sec)}, {(CLOSE_LABEL[t.close_reason] || '').toLowerCase().replace('sl', 'SL').replace('tp', 'TP')}</div>
        {bad.length > 0 && <div className="text-warn truncate">{bad.map((k) => TAGS[k].label).join(', ')}</div>}
      </div>
      <div className="text-right shrink-0">
        <Pnl v={t.net_pnl} cur={cur} className="text-[14px] font-semibold" />
        <div className="num text-[12.5px] text-muted">{t.r_multiple != null ? `${t.r_multiple > 0 ? '+' : ''}${num(t.r_multiple, 2)}R` : ''}</div>
        <div className="num text-[12.5px] text-faint">{t.pips != null ? `${t.pips > 0 ? '+' : ''}${num(t.pips, 1)} pip` : ''}</div>
      </div>
    </button>
  )
}
