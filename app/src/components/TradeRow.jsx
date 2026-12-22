import { fmtDate, fmtTime, duration, num } from '../lib/format'
import { TAGS } from '../lib/stats'
import { Pnl } from './ui'

export default function TradeRow({ t, cur, tags = [], onOpen }) {
  const bad = tags.filter((k) => TAGS[k].tone === 'down' || TAGS[k].tone === 'warn')
  return (
    <button onClick={() => onOpen(t)} className="w-full flex items-start justify-between gap-3 px-4 py-3 text-left hover:bg-raised/60 active:bg-raised">
      <div className="min-w-0">
        <div className="text-[15px]"><span className="font-semibold">{t.symbol}</span> <span className="text-muted text-[13px]">{t.direction === 'buy' ? 'Buy' : 'Sell'} <span className="num">{num(t.volume, 2)}</span></span></div>
        <div className="text-[12.5px] text-faint mt-0.5 num">{fmtDate(t.close_time)} {fmtTime(t.close_time)}, {duration(t.duration_sec)}</div>
        {bad.length > 0 && <div className="text-[12.5px] text-warn mt-0.5 truncate">{bad.map((k) => TAGS[k].label).join(', ')}</div>}
      </div>
      <div className="text-right shrink-0">
        <Pnl v={t.net_pnl} cur={cur} className="text-[15px] font-semibold" />
        <div className="num text-[12.5px] text-faint mt-0.5">{t.r_multiple != null ? `${t.r_multiple > 0 ? '+' : ''}${num(t.r_multiple, 2)}R` : t.pips != null ? `${t.pips > 0 ? '+' : ''}${num(t.pips, 1)} pip` : ''}</div>
      </div>
    </button>
  )
}
