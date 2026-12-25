import { useEffect, useMemo, useState } from 'react'
import TradeTable, { nilai } from '../components/TradeTable'
import { unduhCsv } from '../lib/csv'
import { Empty, Pnl } from '../components/ui'
import { SOURCE_LABEL, TAGS, extras, outcome, summarize } from '../lib/stats'
import { duration, money, num, pct } from '../lib/format'

/* urutan kotak pilih di HP memakai kunci kolom yang sama dengan tabel */
const URUT = [['tutup:-1', 'Terbaru dulu'], ['hasil:-1', 'Untung terbesar'], ['hasil:1', 'Rugi terbesar'], ['r:-1', 'R terbesar'], ['lama:-1', 'Durasi terlama'], ['lot:-1', 'Lot terbesar']]
const SEHALAMAN = 50

export default function TradesPage({ ctx }) {
  const { trades, account, tags, openTrade } = ctx
  const [res, setRes] = useState('all')
  const [sym, setSym] = useState('all')
  const [src, setSrc] = useState('all')
  const [tag, setTag] = useState('all')
  const [sort, setSort] = useState(['tutup', -1])
  const [kolom, setKolomState] = useState(() => { try { return localStorage.getItem('kolom') || 'lengkap' } catch { return 'lengkap' } })
  const setKolom = (k) => { setKolomState(k); try { localStorage.setItem('kolom', k) } catch { /* abaikan */ } }
  const onSort = (id) => setSort(([k, d]) => (k === id ? [k, -d] : [id, -1]))
  const [q, setQ] = useState('')
  const [batas, setBatas] = useState(SEHALAMAN)
  const symbols = useMemo(() => [...new Set(trades.map((t) => t.symbol))].sort(), [trades])
  const sources = useMemo(() => [...new Set(trades.map((t) => t.source))], [trades])
  const list = useMemo(() => trades.filter((t) =>
    (res === 'all' || outcome(t) === res) && (sym === 'all' || t.symbol === sym) && (src === 'all' || t.source === src) &&
    (tag === 'all' || (tags.get(t.position_id) || []).includes(tag)) && (!q || String(t.position_id).includes(q.trim()))
  
  ).sort((a, b) => { const x = nilai(sort[0], a, { tags }), y = nilai(sort[0], b, { tags }); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort[1] || new Date(b.close_time) - new Date(a.close_time) }), [trades, res, sym, src, tag, sort, q, tags])
  useEffect(() => setBatas(SEHALAMAN), [list])
  const s = summarize(list), x = extras(list)
  const disaring = res !== 'all' || sym !== 'all' || src !== 'all' || tag !== 'all' || q
  const reset = () => { setRes('all'); setSym('all'); setSrc('all'); setTag('all'); setQ('') }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="seg max-md:w-full max-md:[&>button]:flex-1" role="group" aria-label="Hasil trade">{[['all', 'Semua'], ['win', 'Untung'], ['loss', 'Rugi'], ['be', 'Impas']].map(([id, l]) => <button key={id} data-on={res === id} onClick={() => setRes(id)}>{l}</button>)}</div>
        <div className="grid grid-cols-2 md:flex gap-2 w-full md:w-auto">
          <select aria-label="Pair" className="pilih" value={sym} onChange={(e) => setSym(e.target.value)}><option value="all">Semua pair</option>{symbols.map((x) => <option key={x}>{x}</option>)}</select>
          <select aria-label="Catatan" className="pilih" value={tag} onChange={(e) => setTag(e.target.value)}><option value="all">Semua catatan</option>{Object.entries(TAGS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          <select aria-label="Sumber" className="pilih" value={src} onChange={(e) => setSrc(e.target.value)}><option value="all">Semua sumber</option>{sources.map((x) => <option key={x} value={x}>{SOURCE_LABEL[x] || x}</option>)}</select>
          <select aria-label="Urutan" className="pilih md:hidden" value={sort.join(':')} onChange={(e) => { const [k, d] = e.target.value.split(':'); setSort([k, +d]) }}>{URUT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <input aria-label="Nomor tiket" className="pilih !bg-none col-span-2 md:w-[130px]" placeholder="Nomor tiket" inputMode="numeric" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="hidden md:inline-flex seg ml-auto" role="group" aria-label="Kolom tabel">{[['ringkas', 'Kolom ringkas'], ['lengkap', 'Kolom lengkap']].map(([id, l]) => <button key={id} data-on={kolom === id} onClick={() => setKolom(id)}>{l}</button>)}</div>
        <button onClick={() => unduhCsv(list, tags, ctx.accounts)} disabled={!list.length} className="chip h-[34px]">Unduh CSV</button>
        {disaring && <button onClick={reset} className="text-[13.5px] text-accent font-medium px-1 hover:underline">Hapus saringan</button>}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[13px] text-muted">
        <span><b className="num text-ink">{list.length}</b> trade</span>
        {list.length > 0 && <><span>Menang <b className="num text-ink">{pct(s.winRate, 0)}</b></span>
          <span>Profit factor <b className="num text-ink">{s.profitFactor === Infinity ? '∞' : num(s.profitFactor, 2)}</b></span>
          <span>Rata-rata <b className="num text-ink">{s.avgR != null ? `${num(s.avgR, 2)}R` : '–'}</b></span>
          <span>Untung rata-rata <b className="num text-ink">{money(s.avgWin, account.currency)}</b></span>
          <span>Rugi rata-rata <b className="num text-ink">{money(s.avgLoss, account.currency)}</b></span>
          <span>Lama untung <b className="num text-ink">{duration(x.durWin && Math.round(x.durWin))}</b>, rugi <b className="num text-ink">{duration(x.durLoss && Math.round(x.durLoss))}</b></span>
          <span>Biaya <b className="num text-ink">{money(x.fees, account.currency)}</b></span>
          <span>Hasil <Pnl v={s.net} cur={account.currency} className="font-semibold" /></span></>}
      </div>
      <div className="card overflow-hidden">
        {list.length === 0 ? <Empty title="Tidak ada trade yang cocok">{disaring ? 'Longgarkan atau hapus saringan di atas.' : 'Pilih periode atau pasar lain.'}</Empty>
          : <TradeTable set={kolom} sort={sort} onSort={onSort} list={list.slice(0, batas)} cur={account.currency} tags={tags} onOpen={(t) => openTrade(t, list)} />}
      </div>
      {list.length > batas && <button onClick={() => setBatas(batas + SEHALAMAN)} className="chip w-full md:w-auto md:mx-auto block !py-2.5 !px-5">Tampilkan {Math.min(SEHALAMAN, list.length - batas)} trade berikutnya ({list.length - batas} tersisa)</button>}
    </div>
  )
}
