import { useMemo, useState } from 'react'
import { Empty } from '../components/ui'
import Rekaman from '../components/Rekaman'
import Calendar from '../components/Calendar'
import GroupBars from '../components/GroupBars'
import TradeTable, { price } from '../components/TradeTable'
import { DIMENSIONS, label } from '../lib/dna'
import { CLOSE_LABEL, DAYS, SESSIONS, SOURCE_LABEL, TAGS, breakdown, dailyMap, extras, previousRange, session, summarize } from '../lib/stats'
import { MARKETS } from '../lib/markets'
import { ago, duration, fmtDate, fmtTime, money, num, pct, pnlColor } from '../lib/format'

export const syncTone = (iso) => { const a = iso ? Date.now() - new Date(iso) : Infinity; return a < 45 * 60e3 ? 'bg-up' : a < 6 * 3600e3 ? 'bg-warn' : 'bg-down' }
const wibDay = (iso) => DAYS[new Date(+new Date(iso) + 7 * 3600e3).getUTCDay()]

/** Garis kecil netral: arah perkembangan tanpa sumbu. */
function Garis({ values }) {
  if (!values || values.length < 3) return null
  const lo = Math.min(...values), hi = Math.max(...values), k = hi - lo || 1
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * 60).toFixed(1)},${(19 - ((v - lo) / k) * 16).toFixed(1)}`).join('')
  return <svg aria-hidden viewBox="0 0 60 22" className="w-[60px] h-[22px] shrink-0 hidden 2xl:block"><path d={d} fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeLinejoin="round" /></svg>
}

function Angka({ items }) {
  return (
    <dl className="card grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 overflow-hidden">
      {items.map(([k, v, sub, o = {}]) => (
        <div key={k} title={o.ket} className="px-3 md:px-4 py-2 -mr-px -mb-px border-r border-b border-line flex items-end justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <dt className="text-[12px] text-muted truncate">{k}</dt>
            <dd className={`num text-[17px] md:text-[19px] font-semibold leading-tight ${o.tone || ''}`} style={{ fontStretch: '102%' }}>{v}</dd>
            <dd className="tabel text-[12px] text-faint num truncate" title={typeof sub === 'string' ? sub : undefined}>{sub}</dd>
          </div>
          {o.garis && <Garis values={o.garis} />}
        </div>
      ))}
    </dl>
  )
}

function Akun({ ctx }) {
  const { linked, selected, setAccountId } = ctx, cur = 'USD'
  const total = linked.reduce((a, x) => a + Math.max(0, +x.balance || 0), 0) || 1
  return (
    <section className="card overflow-x-auto scroll-thin">
      <table className="padat">
        <thead><tr>
          <th>Akun</th><th className="hidden md:table-cell">Broker</th><th className="hidden md:table-cell">Pasar</th><th className="r">Saldo</th><th className="r hidden md:table-cell">Ekuitas</th>
          <th className="r hidden md:table-cell">Porsi</th><th className="r">Trade</th><th className="r hidden md:table-cell">Win</th><th className="r">Hasil</th><th className="r hidden md:table-cell">Sinkron</th>
        </tr></thead>
        <tbody>
          {linked.map((a) => {
            const on = selected?.id === a.id
            return (
              <tr key={a.id} className={`klik ${selected && !on ? 'opacity-50' : ''}`} onClick={() => setAccountId(on ? 'all' : a.id)}>
                <td><button aria-pressed={on} className="font-semibold flex items-center gap-2" title={`Sinkron ${ago(a.last_sync_at)}`}><span className={`w-1.5 h-1.5 rounded-full shrink-0 ${syncTone(a.last_sync_at)}`} />{a.name}</button></td>
                <td className="hidden md:table-cell text-muted">{a.broker}{a.orig_currency && a.orig_currency !== 'USD' ? `, ${a.orig_currency}` : ''}</td>
                <td className="hidden md:table-cell text-muted">{a.markets.filter((m) => m !== 'other').map((m) => MARKETS.find((x) => x[0] === m)?.[1]).join(', ') || '–'}</td>
                <td className="r font-semibold">{money(+a.balance, cur)}</td>
                <td className="r hidden md:table-cell text-muted">{money(+a.equity, cur)}</td>
                <td className="r hidden md:table-cell text-muted">{pct(Math.max(0, +a.balance || 0) / total, 0)}</td>
                <td className="r text-muted">{a.n}</td>
                <td className="r hidden md:table-cell text-muted">{a.n ? pct(a.wins / a.n, 0) : '–'}</td>
                <td className={`r font-semibold ${pnlColor(a.net)}`}>{a.n ? money(a.net, cur, { sign: true }) : '–'}</td>
                <td className="r hidden md:table-cell text-muted">{ago(a.last_sync_at)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

function Posisi({ positions, cur, sync }) {
  return (
    <section className="card overflow-x-auto scroll-thin">
      {positions.length === 0 ? <p className="px-3.5 py-2.5 text-[13px] text-muted">Tidak ada posisi terbuka saat sinkron terakhir ({ago(sync)}).</p> : (
        <table className="padat">
          <thead><tr><th>Posisi terbuka</th><th className="r">Mengambang</th><th className="r">Lot</th><th className="r">Masuk</th><th className="r">Sekarang</th><th className="r">SL</th><th className="r">TP</th><th className="r">Sejak</th></tr></thead>
          <tbody>{positions.map((p) => (
            <tr key={`${p.account_id}-${p.ticket}`}>
              <td><b className="font-semibold">{p.symbol}</b> {p.direction === 'buy' ? 'Buy' : 'Sell'}</td>
              <td className={`r font-semibold ${pnlColor(+p.profit)}`}>{money(+p.profit + +(p.swap || 0), cur, { sign: true })}</td><td className="r">{num(+p.volume, 2)}</td><td className="r">{price(p.open_price)}</td><td className="r">{price(p.current_price)}</td>
              <td className="r">{p.sl ? price(p.sl) : <span className="text-warn">Tidak ada</span>}</td><td className="r text-muted">{p.tp ? price(p.tp) : '–'}</td>
              <td className="r text-muted">{fmtDate(p.open_time)} {fmtTime(p.open_time)}</td>
            </tr>))}</tbody>
        </table>
      )}
    </section>
  )
}

/** Rincian untung dan rugi: perbandingan bruto, lalu angka pendukungnya. */
function Rincian({ s, x, cur, openTrade }) {
  const total = s.gp + s.gl || 1
  const rows = [
    ['Untung kotor', money(s.gp, cur, { sign: true }), 'text-up'], ['Rugi kotor', money(-s.gl, cur, { sign: true }), 'text-down'],
    ['Rata-rata untung', money(s.avgWin, cur, { sign: true })], ['Rata-rata rugi', money(s.avgLoss, cur, { sign: true })],
    ['Untung terbesar', money(s.best?.net_pnl, cur, { sign: true }), 'text-up', s.best], ['Rugi terbesar', money(s.worst?.net_pnl, cur, { sign: true }), 'text-down', s.worst],
    ['Lama trade untung', duration(x.durWin && Math.round(x.durWin))], ['Lama trade rugi', duration(x.durLoss && Math.round(x.durLoss))],
    ['Hari untung / rugi', `${x.greenDays} / ${x.redDays}`], ['Rata-rata per hari', money(x.perDay, cur, { sign: true })],
    ['Efisiensi exit', pct(x.avgEff, 0)], ['Komisi dan swap', money(x.fees, cur, { sign: true })],
  ]
  return (
    <section className="card p-3 md:p-4">
      <h2 className="judul mb-2.5">Rincian untung dan rugi</h2>
      <div className="flex gap-0.5 h-2.5" role="img" aria-label={`Untung kotor ${pct(s.gp / total, 0)}, rugi kotor ${pct(s.gl / total, 0)}`}>
        <span className="rounded-l-sm bg-up" style={{ width: `${(s.gp / total) * 100}%` }} /><span className="rounded-r-sm bg-down" style={{ width: `${(s.gl / total) * 100}%` }} />
      </div>
      <div className="flex justify-between text-[12px] text-muted mt-1 mb-1.5 num"><span>{s.wins} untung</span>{s.be > 0 && <span>{s.be} impas</span>}<span>{s.losses} rugi</span></div>
      <dl className="tabel text-[13px]">
        {rows.map(([k, v, tone, t]) => (
          <div key={k} className="flex justify-between gap-3 py-[3.5px] border-t border-line/60"><dt className="text-muted">{k}</dt>
            <dd className={`num font-medium ${tone || ''}`}>{t ? <button className="underline decoration-line underline-offset-4 hover:decoration-current" title={`${t.symbol}, ${fmtDate(t.close_time)}. Buka trade ini`} onClick={() => openTrade(t)}>{v}</button> : v}</dd></div>
        ))}
      </dl>
    </section>
  )
}

function Dna({ dna, onOpen }) {
  if (!dna) return <section className="card p-3 md:p-4 text-[13px] text-muted"><h2 className="judul text-ink mb-1">Trader DNA</h2>Skor muncul setelah 30 trade di periode ini.</section>
  return (
    <section className="card p-3 md:p-4">
      <div className="flex items-baseline justify-between mb-2"><h2 className="judul">Trader DNA</h2><span className="num text-[13px] text-muted"><b className="text-ink text-[15px]">Grade {dna.grade}</b> {dna.overall}/100</span></div>
      <div className="space-y-1.5">
        {DIMENSIONS.map(([k, name]) => {
          const v = dna.scores[k], [lbl] = label(v), lemah = k === dna.weakest
          return (
            <div key={k} className="grid grid-cols-[84px_minmax(0,1fr)_24px] items-center gap-2.5 text-[13px]" title={lbl}>
              <span className={lemah ? 'font-semibold' : 'text-muted'}>{name.replace('Manajemen Risiko', 'Risiko')}</span>
              <span className="h-2 rounded-sm bg-raised overflow-hidden"><span className="block h-full rounded-sm" style={{ width: `${v}%`, background: lemah ? 'var(--warn)' : 'var(--accent)' }} /></span>
              <span className="num text-right font-semibold">{v}</span>
            </div>
          )
        })}
      </div>
      <p className="text-[13px] text-muted mt-2.5 leading-snug"><span className="text-ink font-semibold">Perlu dibenahi:</span> {dna.details[dna.weakest].tip}</p>
      <button onClick={onOpen} className="text-[13px] text-accent font-medium hover:underline mt-1.5">Buka rincian skor</button>
    </section>
  )
}

export default function Overview({ ctx }) {
  const { account, s, pm, trades, allTrades, accountTrades, positions, tags, openTrade, go, dna, curve, market, setMarket, range, period } = ctx
  const cur = account.currency
  const now = new Date(Date.now() + 7 * 3600e3)
  const [ym, setYm] = useState([now.getUTCFullYear(), now.getUTCMonth()])
  const move = (d) => setYm(([y, m]) => { const n = new Date(Date.UTC(y, m + d, 1)); return [n.getUTCFullYear(), n.getUTCMonth()] })
  const openDna = () => { try { localStorage.setItem('analitik-tab', 'dna') } catch { /* abaikan */ } go('analitik') }

  const x = useMemo(() => extras(trades, pm.points), [trades, pm])
  const prev = useMemo(() => {
    const p = previousRange(range)
    if (!p) return null
    const ts = allTrades.filter((t) => { const c = +new Date(t.close_time); return c >= p[0] && c < p[1] })
    return ts.length ? summarize(ts) : null
  }, [allTrades, range])
  const daily = useMemo(() => dailyMap(allTrades), [allTrades])
  const cum = useMemo(() => { let a = 0; return trades.map((t) => (a += +t.net_pnl)) }, [trades])
  const g = useMemo(() => ({
    pasar: MARKETS.slice(1).map(([id, l]) => {
      const ts = accountTrades.filter((t) => { const c = +new Date(t.close_time); return t.market === id && (!range[0] || c >= range[0]) && (!range[1] || c < range[1]) })
      return { id, key: l, ...summarize(ts), net: ts.reduce((a, t) => a + +t.net_pnl, 0) }
    }),
    pair: breakdown(trades, (t) => t.symbol).slice(0, 7),
    sesi: breakdown(trades, (t) => session(t.open_time), SESSIONS),
    hari: breakdown(trades, (t) => wibDay(t.open_time), ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']),
    arah: breakdown(trades, (t) => (t.direction === 'buy' ? 'Buy' : 'Sell'), ['Buy', 'Sell']),
    sumber: breakdown(trades, (t) => SOURCE_LABEL[t.source] || t.source),
    tutup: breakdown(trades, (t) => CLOSE_LABEL[t.close_reason] || 'Lainnya'),
    biasa: Object.entries(TAGS).map(([k, v]) => ({ id: k, key: v.label, ...summarize(trades.filter((t) => (tags.get(t.position_id) || []).includes(k))) })).filter((r) => r.n).sort((a, b) => a.net - b.net),
    durasi: breakdown(trades, (t) => { const h = t.duration_sec / 3600; return h < 0.25 ? 'Di bawah 15 menit' : h < 1 ? '15 sampai 60 menit' : h < 4 ? '1 sampai 4 jam' : h < 12 ? '4 sampai 12 jam' : 'Di atas 12 jam' }, ['Di bawah 15 menit', '15 sampai 60 menit', '1 sampai 4 jam', '4 sampai 12 jam', 'Di atas 12 jam']),
  }), [trades, accountTrades, range, tags])
  const recent = useMemo(() => trades.slice(-14).reverse(), [trades])
  const [hari, setHari] = useState(null)
  // tanpa pilihan: hari trading terakhir di bulan yang tampil
  const bulan = `${ym[0]}-${String(ym[1] + 1).padStart(2, '0')}`
  const pilihan = daily.get(hari?.startsWith(bulan) ? hari : [...daily.keys()].filter((k) => k.startsWith(bulan)).sort().at(-1))
  const openDay = (list) => list?.length && openTrade(list[0], list)
  const rr = s.avgWin && s.avgLoss ? s.avgWin / -s.avgLoss : null
  const lalu = (a, b, f) => (prev && b != null && isFinite(b) && a != null && isFinite(a) ? `, sebelumnya ${f(b)}` : '')
  const floating = positions.reduce((a, p) => a + +p.profit + +(p.swap || 0), 0)
  const $ = (v) => money(v, cur, { sign: true })

  if (s.n === 0) return (
    <div className="space-y-3">
      <Akun ctx={ctx} />
      <Posisi positions={positions} cur={cur} sync={account.last_sync_at} />
      <div className="card"><Empty title="Belum ada trade di pilihan ini">Ganti periode atau pasar di atas. Trade baru muncul sendiri setelah sinkron berikutnya, paling lama 15 menit.</Empty></div>
    </div>
  )

  return (
    <div className="space-y-3">
      <Angka items={[
        ['Hasil bersih', $(s.net), (market === 'all' && pm.gain != null ? `Modal ${pct(pm.gain, 1, true)}` : `${s.n} trade`) + lalu(s.net, prev?.net, $), { tone: pnlColor(s.net), garis: cum, ket: 'Setelah komisi dan swap. Setoran tidak dihitung.' }],
        ['Win rate', pct(s.winRate, 1), `${s.wins} dari ${s.n} trade` + lalu(s.winRate, prev?.winRate, (v) => pct(v, 0))],
        ['Profit factor', s.profitFactor === Infinity ? '∞' : num(s.profitFactor, 2), (s.profitFactor >= 1.5 ? 'Sehat' : s.profitFactor >= 1 ? 'Tipis, sasaran 1,5' : 'Rugi, di bawah 1') + lalu(s.profitFactor, prev?.profitFactor, (v) => num(v, 2)), { ket: 'Untung kotor dibagi rugi kotor' }],
        ['Rata-rata per trade', $(s.expectancy), s.avgR != null ? `${s.avgR > 0 ? '+' : ''}${num(s.avgR, 2)}R per trade` : 'Tanpa data SL', { tone: pnlColor(s.expectancy) }],
        ['Untung : rugi', rr ? `${num(rr, 2)} : 1` : '–', `${$(s.avgWin)} lawan ${$(s.avgLoss)}`, { ket: 'Rata-rata untung dibanding rata-rata rugi' }],
        ['Jumlah trade', num(s.n, 0), `${num(x.perWeek, 1)} per minggu, ${x.days} hari aktif`],
        ['Saldo', money(+account.balance, cur), positions.length ? `Mengambang ${$(floating)}` : `Ekuitas ${money(+account.equity, cur)}`],
        ['Drawdown terdalam', pct(pm.maxDD, 1), `Sekarang ${pct(x.ddNow, 1)}`, { garis: pm.points.map((p) => p.ddRel), ket: 'Dari puncak, tanpa pengaruh setoran' }],
        ['Sharpe', x.sharpe != null ? num(x.sharpe, 2) : '–', x.sharpe != null ? 'Harian, disetahunkan' : 'Butuh 20 hari trading'],
        ['Runtun terpanjang', `${s.maxWinStreak} / ${s.maxLossStreak}`, x.run ? `Sekarang ${Math.abs(x.run)}× ${x.run > 0 ? 'untung' : 'rugi'}` : 'Untung / rugi', { ket: 'Untung beruntun / rugi beruntun' }],
        ['Pakai stop loss', pct(s.slRate, 0), x.noSl ? `${x.noSl} trade tanpa SL` : 'Semua trade ber-SL', { tone: s.slRate < 0.8 ? 'text-warn' : '' }],
        ['Setoran bersih', money(pm.deposits + pm.withdrawals, cur), `Masuk ${money(pm.deposits, cur)}, keluar ${money(-pm.withdrawals, cur)}`],
      ]} />

      <div className="grid min-[2000px]:grid-cols-2 gap-3 items-start"><Akun ctx={ctx} /><Posisi positions={positions} cur={cur} sync={account.last_sync_at} /></div>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_316px] gap-3 items-start">
        <div className="space-y-3">
          <div className="grid lg:grid-cols-[minmax(0,1fr)_256px] gap-3">
            <Rekaman trades={trades} curve={curve} range={range} cur={cur} filtered={market !== 'all'} onDay={openDay} />
            <Rincian s={s} x={x} cur={cur} openTrade={openTrade} />
          </div>
          <section className="card overflow-hidden">
            <div className="flex items-baseline justify-between px-3.5 pt-3 pb-1"><h2 className="judul">Trade terakhir</h2><button onClick={() => go('trade')} className="text-[13px] text-accent font-medium hover:underline">Semua {s.n} trade</button></div>
            <TradeTable set="ringkasan" list={recent} cur={cur} tags={tags} onOpen={(t) => openTrade(t)} />
          </section>
        </div>
        <div className="grid md:max-xl:grid-cols-2 gap-3 items-start">
          <section className="card p-3 md:p-3.5">
            <Calendar ringkas year={ym[0]} month={ym[1]} daily={daily} cur={cur} selected={hari} onMonth={move} onSelect={setHari} />
            {pilihan && (
              <div className="mt-2.5 border-t border-line pt-2">
                <div className="flex justify-between text-[13px] mb-1"><span className="font-semibold">{fmtDate(pilihan.trades[0].close_time)}, {pilihan.trades.length} trade</span><span className={`num font-semibold ${pnlColor(pilihan.pnl)}`}>{$(pilihan.pnl)}</span></div>
                <div className="max-h-[132px] overflow-y-auto scroll-thin">
                  {pilihan.trades.map((t) => <button key={t.position_id} onClick={() => openTrade(t, pilihan.trades)} className="tabel w-full flex justify-between gap-2 py-1 text-[12.5px] num text-left hover:bg-raised/60"><span className="truncate"><span className="text-faint">{fmtTime(t.close_time)}</span> {t.symbol} <span className="text-muted">{t.direction === 'buy' ? 'Buy' : 'Sell'} {num(+t.volume, 2)}</span></span><span className={pnlColor(t.net_pnl)}>{$(+t.net_pnl)}</span></button>)}
                </div>
              </div>
            )}
          </section>
          <Dna dna={dna} onOpen={openDna} />
          <GroupBars title="Pasar" rows={g.pasar} cur={cur} active={market === 'all' ? null : market} onPick={(id) => setMarket(market === id ? 'all' : id)} />
          <GroupBars title="Arah" rows={g.arah} cur={cur} />
        </div>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
        <GroupBars title="Pair" rows={g.pair} cur={cur} />
        <GroupBars title="Sesi buka" rows={g.sesi} cur={cur} />
        <GroupBars title="Hari buka" rows={g.hari} cur={cur} />
        <GroupBars title="Lama posisi" rows={g.durasi} cur={cur} />
        <GroupBars title="Kebiasaan terdeteksi" rows={g.biasa} cur={cur} />
        <div className="space-y-3"><GroupBars title="Cara ditutup" rows={g.tutup} cur={cur} /><GroupBars title="Sumber order" rows={g.sumber} cur={cur} /></div>
      </div>
    </div>
  )
}
