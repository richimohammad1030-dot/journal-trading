import { useMemo, useState } from 'react'
import { Empty } from '../components/ui'
import Rekaman from '../components/Rekaman'
import Calendar from '../components/Calendar'
import GroupBars from '../components/GroupBars'
import TradeTable from '../components/TradeTable'
import { DIMENSIONS, label } from '../lib/dna'
import { SESSIONS, breakdown, dailyMap, session, summarize } from '../lib/stats'
import { MARKETS } from '../lib/markets'
import { ago, fmtDate, fmtTime, money, num, pct, pnlColor } from '../lib/format'

const PERIODE = { all: 'semua waktu', today: 'hari ini', week: 'minggu ini', month: 'bulan ini', '30d': '30 hari terakhir', '90d': '90 hari terakhir', ytd: 'tahun ini' }
export const syncTone = (iso) => { const a = iso ? Date.now() - new Date(iso) : Infinity; return a < 45 * 60e3 ? 'bg-up' : a < 6 * 3600e3 ? 'bg-warn' : 'bg-down' }

/** Kalimat penjelas angka utama, dalam bahasa sehari-hari. */
function Kalimat({ s, cur }) {
  const pf = s.profitFactor
  return (
    <p className="text-[15px] md:text-[16.5px] leading-relaxed text-muted max-w-[54ch]">
      <span className="text-ink num">{s.n} trade</span> selesai, <span className="text-ink num">{pct(s.winRate, 0)}</span> berakhir untung.{' '}
      {pf === Infinity ? 'Belum ada trade yang rugi.' : pf != null && isFinite(pf) && <>Setiap $1 yang hilang di trade rugi diimbangi <span className={`num font-semibold ${pf >= 1 ? 'text-up' : 'text-down'}`}>{money(pf, cur)}</span> dari trade untung.</>}
    </p>
  )
}

function Akun({ ctx }) {
  const { linked, selected, setAccountId, positions, account } = ctx
  const cur = 'USD'
  const total = linked.reduce((a, x) => a + (+x.balance || 0), 0)
  const floating = positions.reduce((a, p) => a + +p.profit + +(p.swap || 0), 0)
  return (
    <div>
      <table className="w-full text-[14px]">
        <thead><tr className="text-[12.5px] text-faint border-b border-line"><th className="font-normal text-left pb-2">Akun</th><th className="font-normal text-right pb-2">Saldo</th><th className="font-normal text-right pb-2 pl-3">Hasil</th></tr></thead>
        <tbody>
          {linked.map((a) => {
            const on = selected?.id === a.id
            return (
              <tr key={a.id} onClick={() => setAccountId(on ? 'all' : a.id)} className={`border-b border-line/70 cursor-pointer hover:bg-raised/50 ${selected && !on ? 'opacity-50' : ''}`}>
                <td className="py-2.5 pr-2 max-w-0 w-full">
                  <button className="block font-medium truncate max-w-full text-left" aria-pressed={on}>{a.name}</button>
                  <span className="flex items-center gap-1.5 text-[12.5px] text-faint truncate"><span className={`w-1.5 h-1.5 rounded-full shrink-0 ${syncTone(a.last_sync_at)}`} />Sinkron {ago(a.last_sync_at)}</span>
                </td>
                <td className="py-2.5 text-right num whitespace-nowrap">{money(+a.balance, cur)}</td>
                <td className={`py-2.5 pl-3 text-right num whitespace-nowrap font-semibold ${pnlColor(a.net)}`}>{a.n ? money(a.net, cur, { sign: true }) : '–'}</td>
              </tr>
            )
          })}
        </tbody>
        {linked.length > 1 && <tfoot><tr><td className="pt-2.5 text-muted">Total</td><td className="pt-2.5 text-right num font-semibold">{money(total, cur)}</td><td /></tr></tfoot>}
      </table>
      <p className="text-[13.5px] text-muted mt-2.5">
        {positions.length === 0 ? 'Tidak ada posisi terbuka.' : <>{positions.length} posisi terbuka, mengambang <span className={`num font-semibold ${pnlColor(floating)}`}>{money(floating, account.currency, { sign: true })}</span>.</>}
      </p>
    </div>
  )
}

/** Deret angka pendukung: satu pita bergaris, bukan kartu terpisah. */
function Pita({ items }) {
  return (
    <dl className="card grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 overflow-hidden">
      {items.map(([k, v, sub, tone]) => (
        <div key={k} className="px-4 md:px-5 py-3.5 -mr-px -mb-px border-r border-b border-line">
          <dt className="text-[13px] text-muted">{k}</dt>
          <dd className={`num text-[21px] font-semibold leading-tight mt-1 ${tone || ''}`} style={{ fontStretch: '106%' }}>{v}</dd>
          <dd className="text-[12.5px] text-faint mt-1 num">{sub}</dd>
        </div>
      ))}
    </dl>
  )
}

function Posisi({ positions, cur }) {
  return (
    <section className="card p-4 md:p-5">
      <h2 className="judul mb-1.5">Posisi terbuka</h2>
      <div className="divide-y divide-line/70">
        {positions.map((p) => (
          <div key={p.ticket} className="flex items-start justify-between gap-3 py-2.5">
            <div className="text-[14px]"><span className="font-medium">{p.symbol}</span> <span className="text-muted">{p.direction === 'buy' ? 'Buy' : 'Sell'} <span className="num">{num(+p.volume, 2)}</span></span>
              <div className="text-[12.5px] text-faint num">Sejak {fmtDate(p.open_time)} {fmtTime(p.open_time)}. {p.sl ? 'SL terpasang' : <span className="text-warn">Tanpa SL</span>}</div></div>
            <span className={`num text-[14px] font-semibold ${pnlColor(+p.profit)}`}>{money(+p.profit, cur, { sign: true })}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

export default function Overview({ ctx }) {
  const { account, s, pm, trades, allTrades, accountTrades, positions, tags, openTrade, go, dna, curve, market, setMarket, range, period } = ctx
  const cur = account.currency
  const [groupBy, setGroupBy] = useState('session')
  const now = new Date(Date.now() + 7 * 3600e3)
  const [ym, setYm] = useState([now.getUTCFullYear(), now.getUTCMonth()])
  const move = (d) => setYm(([y, m]) => { const n = new Date(Date.UTC(y, m + d, 1)); return [n.getUTCFullYear(), n.getUTCMonth()] })
  const openDna = () => { try { localStorage.setItem('analitik-tab', 'dna') } catch { /* abaikan */ } go('analitik') }

  const daily = useMemo(() => dailyMap(allTrades), [allTrades])
  const byMarket = useMemo(() => MARKETS.slice(1).map(([id, l]) => {
    const ts = accountTrades.filter((t) => t.market === id && (!range[0] || +new Date(t.close_time) >= range[0]))
    const x = summarize(ts)
    return { id, key: l, n: ts.length, net: ts.reduce((a, t) => a + +t.net_pnl, 0), winRate: x.winRate }
  }), [accountTrades, range])
  const groups = useMemo(() => groupBy === 'session'
    ? breakdown(trades, (t) => session(t.open_time), SESSIONS)
    : breakdown(trades, (t) => t.symbol).slice(0, 6), [trades, groupBy])
  const recent = useMemo(() => trades.slice(-8).reverse(), [trades])
  const pf = s.profitFactor === Infinity ? '∞' : num(s.profitFactor, 2)
  const openDay = (list) => list?.length && openTrade(list[0], list)

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Kepala: hasil dalam satu angka dan satu kalimat, lalu akun */}
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)] gap-6 lg:gap-12 items-end pt-1">
        <div>
          <div className="text-[14px] text-muted">Hasil bersih {PERIODE[period] || ''}{market !== 'all' ? `, pasar ${MARKETS.find((m) => m[0] === market)?.[1]}` : ''}</div>
          <div className={`angka text-[clamp(46px,12vw,84px)] mt-2.5 mb-4 ${pnlColor(s.net)}`}>{money(s.net || 0, cur, { sign: true })}</div>
          {s.n > 0 && <Kalimat s={s} cur={cur} />}
        </div>
        <Akun ctx={ctx} />
      </div>

      {s.n === 0 ? (
        <div className="card"><Empty title="Belum ada trade di pilihan ini">Ganti periode atau pasar di atas. Trade baru muncul sendiri setelah sinkron berikutnya, paling lama 15 menit.</Empty></div>
      ) : (
        <>
          <Pita items={[
            ['Win rate', pct(s.winRate, 1), `${s.wins} untung, ${s.losses} rugi`],
            ['Profit factor', pf, s.profitFactor >= 1.5 ? 'Sehat, di atas 1,5' : s.profitFactor >= 1 ? 'Tipis, sasaran 1,5' : 'Rugi, di bawah 1', s.profitFactor < 1 ? 'text-down' : ''],
            ['Rata-rata per trade', money(s.expectancy, cur, { sign: true }), s.avgR != null ? `${s.avgR > 0 ? '+' : ''}${num(s.avgR, 2)}R` : 'Tanpa data SL', pnlColor(s.expectancy)],
            ['Sekali untung', money(s.avgWin, cur, { sign: true }), `Sekali rugi ${money(s.avgLoss, cur, { sign: true })}`],
            ['Drawdown terdalam', pct(pm.maxDD, 1), pm.gain != null && market === 'all' ? `Pertumbuhan ${pct(pm.gain, 1, true)}` : 'Dari puncak saldo', 'text-down'],
            ['Rugi beruntun', `${s.maxLossStreak}×`, `Untung beruntun ${s.maxWinStreak}×`],
          ]} />

          <div className="grid xl:grid-cols-[minmax(0,1fr)_380px] gap-5 md:gap-6 items-stretch">
            <Rekaman trades={trades} curve={curve} range={range} cur={cur} filtered={market !== 'all'} onDay={openDay} />
            <div className="flex flex-col gap-5 md:gap-6">
            <section className="card p-4 md:p-5 xl:grow">
              <Calendar ringkas year={ym[0]} month={ym[1]} daily={daily} cur={cur} onMonth={move} onSelect={(k) => openDay(daily.get(k)?.trades)} />
              <p className="text-[12.5px] text-faint mt-3">Pilih satu hari untuk membuka trade-nya.</p>
            </section>
            {positions.length > 0 && <Posisi positions={positions} cur={cur} />}
            </div>
          </div>

          <div className="grid xl:grid-cols-[minmax(0,1fr)_380px] gap-5 md:gap-6 items-start">
            <section className="card overflow-hidden">
              <div className="flex items-baseline justify-between px-4 md:px-5 pt-4 pb-2">
                <h2 className="judul">Trade terakhir</h2>
                <button onClick={() => go('trade')} className="text-[13.5px] text-accent font-medium hover:underline">Buka semua trade</button>
              </div>
              <TradeTable ringkas list={recent} cur={cur} tags={tags} onOpen={(t) => openTrade(t)} />
            </section>

            {dna ? (
              <section className="card p-4 md:p-5">
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="judul">Trader DNA</h2>
                  <span className="num text-[14px] text-muted"><b className="text-ink text-[17px]">Grade {dna.grade}</b> {dna.overall}/100</span>
                </div>
                <div className="space-y-2.5">
                  {DIMENSIONS.map(([k, name]) => {
                    const v = dna.scores[k], [lbl] = label(v), lemah = k === dna.weakest
                    return (
                      <div key={k} className="grid grid-cols-[104px_minmax(0,1fr)_26px] items-center gap-3 text-[13.5px]" title={lbl}>
                        <span className={lemah ? 'font-semibold' : 'text-muted'}>{name.replace('Manajemen Risiko', 'Risiko')}</span>
                        <span className="h-2 rounded-sm bg-raised overflow-hidden"><span className="block h-full rounded-sm" style={{ width: `${v}%`, background: lemah ? 'var(--warn)' : 'var(--accent)' }} /></span>
                        <span className="num text-right font-semibold">{v}</span>
                      </div>
                    )
                  })}
                </div>
                <p className="text-[13.5px] text-muted mt-4 leading-relaxed"><span className="text-ink font-semibold">Yang paling perlu dibenahi:</span> {dna.details[dna.weakest].tip}</p>
                <button onClick={openDna} className="text-[13.5px] text-accent font-medium hover:underline mt-3">Buka rincian skor</button>
              </section>
            ) : <section className="card p-4 md:p-5 text-[14px] text-muted"><h2 className="judul text-ink mb-1">Trader DNA</h2>Skor muncul setelah 30 trade di periode ini.</section>}
          </div>

          <div className="grid md:grid-cols-2 gap-5 md:gap-6 items-start">
            <section className="card p-4 md:p-5">
              <h2 className="judul mb-1.5">Hasil per pasar</h2>
              <GroupBars rows={byMarket} cur={cur} active={market === 'all' ? null : market} onPick={(id) => setMarket(market === id ? 'all' : id)} />
            </section>
            <section className="card p-4 md:p-5">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h2 className="judul">Hasil per {groupBy === 'session' ? 'sesi' : 'pair'}</h2>
                <div className="seg">{[['session', 'Sesi'], ['symbol', 'Pair']].map(([id, l]) => <button key={id} className="!py-1" data-on={groupBy === id} onClick={() => setGroupBy(id)}>{l}</button>)}</div>
              </div>
              <GroupBars rows={groups} cur={cur} />
            </section>
          </div>
        </>
      )}
    </div>
  )
}
