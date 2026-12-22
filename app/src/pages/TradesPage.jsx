import { useEffect, useMemo, useState } from 'react'
import TradeTable from '../components/TradeTable'
import { Empty, Pnl } from '../components/ui'
import { SOURCE_LABEL, TAGS, outcome, summarize } from '../lib/stats'
import { num, pct } from '../lib/format'

const SORTS = { time: (a, b) => new Date(b.close_time) - new Date(a.close_time), pnl: (a, b) => b.net_pnl - a.net_pnl, loss: (a, b) => a.net_pnl - b.net_pnl, r: (a, b) => (b.r_multiple ?? -1e9) - (a.r_multiple ?? -1e9), dur: (a, b) => b.duration_sec - a.duration_sec, lot: (a, b) => b.volume - a.volume }
const SEHALAMAN = 50

export default function TradesPage({ ctx }) {
  const { trades, account, tags, openTrade } = ctx
  const [res, setRes] = useState('all')
  const [sym, setSym] = useState('all')
  const [src, setSrc] = useState('all')
  const [tag, setTag] = useState('all')
  const [sort, setSort] = useState('time')
  const [q, setQ] = useState('')
  const [batas, setBatas] = useState(SEHALAMAN)
  const symbols = useMemo(() => [...new Set(trades.map((t) => t.symbol))].sort(), [trades])
  const sources = useMemo(() => [...new Set(trades.map((t) => t.source))], [trades])
  const list = useMemo(() => trades.filter((t) =>
    (res === 'all' || outcome(t) === res) && (sym === 'all' || t.symbol === sym) && (src === 'all' || t.source === src) &&
    (tag === 'all' || (tags.get(t.position_id) || []).includes(tag)) && (!q || String(t.position_id).includes(q.trim()))
  ).sort(SORTS[sort]), [trades, res, sym, src, tag, sort, q, tags])
  useEffect(() => setBatas(SEHALAMAN), [list])
  const s = summarize(list)
  const disaring = res !== 'all' || sym !== 'all' || src !== 'all' || tag !== 'all' || q
  const reset = () => { setRes('all'); setSym('all'); setSrc('all'); setTag('all'); setQ('') }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="seg max-md:w-full max-md:[&>button]:flex-1" role="group" aria-label="Hasil trade">{[['all', 'Semua'], ['win', 'Untung'], ['loss', 'Rugi'], ['be', 'Impas']].map(([id, l]) => <button key={id} data-on={res === id} onClick={() => setRes(id)}>{l}</button>)}</div>
        <div className="grid grid-cols-2 md:flex gap-2 w-full md:w-auto">
          <select aria-label="Pair" className="pilih" value={sym} onChange={(e) => setSym(e.target.value)}><option value="all">Semua pair</option>{symbols.map((x) => <option key={x}>{x}</option>)}</select>
          <select aria-label="Catatan" className="pilih" value={tag} onChange={(e) => setTag(e.target.value)}><option value="all">Semua catatan</option>{Object.entries(TAGS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          <select aria-label="Sumber" className="pilih" value={src} onChange={(e) => setSrc(e.target.value)}><option value="all">Semua sumber</option>{sources.map((x) => <option key={x} value={x}>{SOURCE_LABEL[x] || x}</option>)}</select>
          <select aria-label="Urutan" className="pilih" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="time">Terbaru dulu</option><option value="pnl">Untung terbesar</option><option value="loss">Rugi terbesar</option><option value="r">R terbesar</option><option value="dur">Durasi terlama</option><option value="lot">Lot terbesar</option>
          </select>
          <input aria-label="Nomor tiket" className="pilih !bg-none col-span-2 md:w-[130px]" placeholder="Nomor tiket" inputMode="numeric" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {disaring && <button onClick={reset} className="text-[13.5px] text-accent font-medium px-1 hover:underline">Hapus saringan</button>}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[14px] text-muted">
        <span><b className="num text-ink">{list.length}</b> trade</span>
        {list.length > 0 && <><span>Menang <b className="num text-ink">{pct(s.winRate, 0)}</b></span>
          <span>Profit factor <b className="num text-ink">{s.profitFactor === Infinity ? '∞' : num(s.profitFactor, 2)}</b></span>
          <span>Hasil <Pnl v={s.net} cur={account.currency} className="font-semibold" /></span></>}
      </div>
      <div className="card overflow-hidden">
        {list.length === 0 ? <Empty title="Tidak ada trade yang cocok">{disaring ? 'Longgarkan atau hapus saringan di atas.' : 'Pilih periode atau pasar lain.'}</Empty>
          : <TradeTable list={list.slice(0, batas)} cur={account.currency} tags={tags} onOpen={(t) => openTrade(t, list)} />}
      </div>
      {list.length > batas && <button onClick={() => setBatas(batas + SEHALAMAN)} className="chip w-full md:w-auto md:mx-auto block !py-2.5 !px-5">Tampilkan {Math.min(SEHALAMAN, list.length - batas)} trade berikutnya ({list.length - batas} tersisa)</button>}
    </div>
  )
}
