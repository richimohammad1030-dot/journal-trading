import { useEffect, useMemo, useRef, useState } from 'react'
import { dayKey, fmtDate, money, pct, pnlColor } from '../lib/format'

/** Rekaman trading: garis kumulatif di atas, batang hasil per hari di bawah, satu sumbu waktu.
 *  Mode "hasil" tidak memasukkan setoran/penarikan, jadi garis naik hanya karena trading. */
const DAY = 864e5
const HARI = (key) => Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10))
const MODES = [['hasil', 'Hasil trading'], ['saldo', 'Saldo'], ['dd', 'Drawdown']]

function ticksOf(lo, hi, n = 4) {
  if (!(hi > lo)) return [lo]
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw)
  const out = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.abs(v) < 1e-12 ? 0 : v)
  return out
}

export default function Rekaman({ trades, curve, range, cur, filtered, onDay, tinggi = [212, 72] }) {
  const box = useRef(null)
  const [w, setW] = useState(0)
  const [mode, setMode] = useState('hasil')
  const [hover, setHover] = useState(null)
  const m = filtered ? 'hasil' : mode
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const d = useMemo(() => {
    if (!trades.length) return null
    const per = new Map()
    for (const t of trades) {
      const k = dayKey(t.close_time), v = per.get(k) || { k, pnl: 0, trades: [] }
      v.pnl += +t.net_pnl; v.trades.push(t); per.set(k, v)
    }
    const keys = [...per.keys()].sort()
    const d0 = HARI(keys[0]), d1 = Math.max(HARI(keys.at(-1)), d0 + 4 * DAY)
    const span = (d1 - d0) / DAY + 1
    const lebar = span > 210 ? 7 : 1                       // lebih dari 7 bulan: batang per minggu
    const b = new Map()
    for (const v of per.values()) {
      const i = Math.floor((HARI(v.k) - d0) / DAY / lebar), x = b.get(i) || { i, from: d0 + i * lebar * DAY, pnl: 0, trades: [] }
      x.pnl += v.pnl; x.trades.push(...v.trades); b.set(i, x)
    }
    const bars = [...b.values()].sort((a, z) => a.i - z.i)
    let acc = 0
    for (const x of bars) x.cum = (acc += x.pnl)
    // garis: satu titik per batang untuk hasil; seluruh kurva untuk saldo dan drawdown
    const inR = curve.filter((p) => (!range[0] || p.ts >= range[0]) && (!range[1] || p.ts < range[1]))
    let peak = 0
    const seq = inR.map((p) => { peak = Math.max(peak, p.idx); p = { ...p, dd: p.idx / peak - 1 }; return p })
    const at = (ms) => { const lim = ms + lebar * DAY - 7 * 3600e3; let r = null; for (const p of seq) { if (p.ts < lim) r = p; else break } return r }
    for (const x of bars) { const p = at(x.from); x.saldo = p?.balance ?? null; x.dd = p?.dd ?? null }
    return { bars, span, lebar, d0, n: Math.ceil(span / lebar) }
  }, [trades, curve, range])

  if (!d) return null
  const hp = w < 560
  const L = 8, R = hp ? 46 : 58, T = 14, H1 = hp ? 150 : tinggi[0], GAP = 18, H2 = hp ? 60 : tinggi[1], B = 24
  const H = T + H1 + GAP + H2 + B
  const iw = Math.max(10, w - L - R), dw = iw / d.n
  const x = (i) => L + (i + 0.5) * dw
  const val = (b) => (m === 'hasil' ? b.cum : m === 'saldo' ? b.saldo : b.dd)
  const pts = d.bars.filter((b) => val(b) != null)
  const vs = pts.map(val)
  let lo = Math.min(...vs), hi = Math.max(...vs)
  if (m === 'hasil') { lo = Math.min(0, lo); hi = Math.max(0, hi) }
  if (m === 'dd') { hi = 0; lo = Math.min(-0.01, lo) }
  const padV = (hi - lo || Math.abs(hi) || 1) * 0.06
  const lo2 = m === 'dd' ? lo - padV : lo - padV, hi2 = m === 'dd' ? 0 : hi + padV
  const y = (v) => T + (1 - (v - lo2) / (hi2 - lo2)) * H1
  const awal = m === 'hasil' ? `M${L},${y(0).toFixed(1)}` : ''
  const line = awal + pts.map((b, i) => `${i || awal ? 'L' : 'M'}${x(b.i).toFixed(1)},${y(val(b)).toFixed(1)}`).join('')
  const max2 = Math.max(...d.bars.map((b) => Math.abs(b.pnl)), 1e-9)
  const zero2 = T + H1 + GAP + H2 / 2
  const h2 = (v) => (Math.abs(v) / max2) * (H2 / 2 - 2)
  const bw = Math.max(1.5, Math.min(14, dw * 0.68))
  const fmtY = (v) => (m === 'dd' ? pct(v, 0) : money(v, cur, { compact: true }))
  const last = pts.at(-1)
  const h = hover != null ? d.bars[hover] : null
  // label tanggal: ±1 per 90px, dibulatkan ke hari
  const nT = Math.max(2, Math.min(7, Math.floor(iw / 96)))
  const xt = Array.from({ length: nT }, (_, i) => Math.round((i * (d.n - 1)) / (nT - 1)))
  const move = (e) => {
    const r = box.current.getBoundingClientRect(), px = e.clientX - r.left
    let best = 0
    d.bars.forEach((b, i) => { if (Math.abs(x(b.i) - px) < Math.abs(x(d.bars[best].i) - px)) best = i })
    setHover(best)
  }
  const best = d.bars.reduce((a, b) => (b.pnl > a.pnl ? b : a)), worst = d.bars.reduce((a, b) => (b.pnl < a.pnl ? b : a))
  const tgl = (b) => (d.lebar === 1 ? fmtDate(new Date(b.from).toISOString(), { weekday: 'long', month: 'long' }) : `Pekan ${fmtDate(new Date(b.from).toISOString())}`)

  return (
    <section className="card p-3 md:p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-2">
        <h2 className="judul mr-auto">Rekaman trading</h2>
        {!filtered && <div className="seg">{MODES.map(([id, l]) => <button key={id} data-on={m === id} onClick={() => setMode(id)}>{l}</button>)}</div>}
      </div>
      <div ref={box} className="relative select-none" style={{ height: H }}>
        {w > 0 && (
          <svg width={w} height={H} role="img" aria-label={`Hasil kumulatif ${money(d.bars.at(-1).cum, cur, { sign: true })} dari ${trades.length} trade`}
            onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}
            onClick={() => h && onDay?.(h.trades)} className="block overflow-visible" style={{ cursor: h ? 'pointer' : 'default', touchAction: 'pan-y' }}>
            {ticksOf(lo2, hi2, hp ? 3 : 4).map((v) => (
              <g key={v}>
                <line x1={L} x2={L + iw} y1={y(v)} y2={y(v)} stroke={v === 0 && m !== 'saldo' ? 'var(--faint)' : 'var(--line)'} strokeWidth="1" strokeOpacity={v === 0 ? .7 : .8} />
                <text x={L + iw + 8} y={y(v) + 4} fontSize="11.5" fill="var(--faint)" className="num">{fmtY(v)}</text>
              </g>
            ))}
            {h && <rect x={x(h.i) - Math.max(dw, 6) / 2} y={T - 6} width={Math.max(dw, 6)} height={H1 + GAP + H2 + 6} fill="var(--ink)" opacity=".07" />}
            {pts.length > 1 && m !== 'saldo' && <path d={`${line}L${x(last.i).toFixed(1)},${y(0)}L${m === 'hasil' ? L : x(pts[0].i).toFixed(1)},${y(0)}Z`} fill={m === 'dd' ? 'var(--down)' : 'var(--accent)'} opacity=".13" />}
            <path d={line} fill="none" stroke={m === 'dd' ? 'var(--down)' : 'var(--accent)'} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {last && <circle cx={x(last.i)} cy={y(val(last))} r="4.5" fill={m === 'dd' ? 'var(--down)' : 'var(--accent)'} stroke="var(--surface)" strokeWidth="2" />}
            {h && val(h) != null && <circle cx={x(h.i)} cy={y(val(h))} r="4.5" fill="var(--ink)" stroke="var(--surface)" strokeWidth="2" />}
            <line x1={L} x2={L + iw} y1={zero2} y2={zero2} stroke="var(--faint)" strokeOpacity=".7" />
            {d.bars.map((b, i) => {
              const hh = Math.max(1.5, h2(b.pnl)), r = Math.min(3, bw / 2, hh)
              const X = x(b.i) - bw / 2, up = b.pnl >= 0
              const p = up ? `M${X},${zero2 - 1}v${-(hh - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${hh - r}z` : `M${X},${zero2 + 1}v${hh - r}q0,${r} ${r},${r}h${bw - 2 * r}q${r},0 ${r},${-r}v${-(hh - r)}z`
              return <path key={b.i} d={p} fill={up ? 'var(--up)' : 'var(--down)'} opacity={hover == null || hover === i ? 1 : .45} />
            })}
            <text x={L + iw + 8} y={zero2 + 4} fontSize="11.5" fill="var(--faint)">{d.lebar === 1 ? 'per hari' : 'per pekan'}</text>
            {xt.map((i, k) => (
              <text key={i} x={k === 0 ? L : k === xt.length - 1 ? L + iw : x(i)} y={H - 6} textAnchor={k === 0 ? 'start' : k === xt.length - 1 ? 'end' : 'middle'} fontSize="11.5" fill="var(--faint)">{fmtDate(new Date(d.d0 + i * d.lebar * DAY).toISOString())}</text>
            ))}
          </svg>
        )}
        {h && w > 0 && (
          <div className="card sheet-pop absolute pointer-events-none px-3 py-2 text-[12.5px] w-[176px] z-10" style={{ top: 0, left: Math.max(0, Math.min(w - 176, x(h.i) > w / 2 ? x(h.i) - 192 : x(h.i) + 16)) }}>
            <div className="text-muted">{tgl(h)}</div>
            <div className={`num text-[17px] font-semibold ${pnlColor(h.pnl)}`}>{money(h.pnl, cur, { sign: true })}</div>
            <div className="text-muted num">{h.trades.length} trade{val(h) != null && <>, {m === 'dd' ? 'drawdown' : m === 'saldo' ? 'saldo' : 'total'} {m === 'dd' ? pct(h.dd, 1) : money(val(h), cur, { sign: m === 'hasil' })}</>}</div>
          </div>
        )}
      </div>
      <p className="text-[12px] text-faint mt-1">
        {d.lebar === 1 ? 'Hari' : 'Pekan'} terbaik {tgl(best)} <span className="num text-up">{money(best.pnl, cur, { sign: true })}</span>
        {worst.pnl < 0 && <>, terburuk {tgl(worst)} <span className="num text-down">{money(worst.pnl, cur, { sign: true })}</span></>}.
        {m === 'hasil' ? ' Setoran dan penarikan tidak dihitung.' : m === 'saldo' ? ' Lonjakan saldo bisa berasal dari setoran atau penarikan.' : ' Dihitung dari puncak, tanpa pengaruh setoran.'}
      </p>
    </section>
  )
}
