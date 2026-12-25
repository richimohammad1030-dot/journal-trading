import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { supabase, loadAccounts, loadAllData, accountsToUsd, demoData, demoPublicProfile } from './lib/data'
import { traderDNA } from './lib/dna'
import { PERIODS, buildCurve, computeTags, periodMetrics, periodRange, summarize } from './lib/stats'
import { MARKETS, market as marketOf } from './lib/markets'
import { ago, setSamar } from './lib/format'
import { I, Icon } from './components/icons'
import { Skeleton, Empty } from './components/ui'
import TradeDetail from './components/TradeDetail'
import CommandPalette from './components/CommandPalette'
import Login from './pages/Login'
import Overview, { syncTone } from './pages/Overview'
import CalendarPage from './pages/CalendarPage'
import TradesPage from './pages/TradesPage'
import AnalyticsPage from './pages/AnalyticsPage'
import AccountPage from './pages/AccountPage'
import ReportsPage from './pages/ReportsPage'
import PublicProfile from './pages/PublicProfile'
import SetPassword from './pages/SetPassword'

const NAV = [
  ['ringkasan', 'Ringkasan', I.home, Overview, true],
  ['trade', 'Trade', I.list, TradesPage, true],
  ['kalender', 'Kalender', I.cal, CalendarPage, false],
  ['analitik', 'Analitik', I.chart, AnalyticsPage, true],
  ['rapor', 'Rapor', I.doc, ReportsPage, false],
]
const ACCOUNT_ROUTE = ['akun', 'Akun', I.user, AccountPage, false]
const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d } catch { return d } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* abaikan */ } },
}
const routeFromHash = () => (location.hash.replace('#/', '') || 'ringkasan')

/** Kotak pilih ringkas: memakai <select> bawaan, jadi di HP muncul pemilih sistem */
const Pilih = ({ label, value, onChange, options, className = '' }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`pilih ${className}`}>
    {options.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
  </select>
)
const TEMA = [['dark', 'Gelap'], ['light', 'Terang'], ['system', 'Otomatis']]
/** Rentang tanggal sendiri (WIB, kedua tanggal ikut dihitung) */
const Tanggal = ({ v, onChange }) => (<>
  <input type="date" aria-label="Dari tanggal" className="pilih" value={v[0]} max={v[1] || undefined} onChange={(e) => onChange([e.target.value, v[1]])} />
  <input type="date" aria-label="Sampai tanggal" className="pilih" value={v[1]} min={v[0] || undefined} onChange={(e) => onChange([v[0], e.target.value])} />
</>)
const PERIODE = PERIODS.map(([id, l]) => [id, id === 'all' ? 'Semua waktu' : l])

export default function App() {
  const [session, setSession] = useState(undefined)
  const [recovery, setRecovery] = useState(false)
  const DEMO_ONLY = import.meta.env.VITE_DEMO_ONLY === '1'
  const [demo, setDemo] = useState(() => DEMO_ONLY || new URLSearchParams(location.search).has('demo'))
  const [route, setRoute] = useState(routeFromHash)
  const [theme, setThemeState] = useState(() => store.get('theme', 'dark'))
  const [period, setPeriod] = useState(() => store.get('period', 'all'))
  const [rentang, setRentangState] = useState(() => { try { return JSON.parse(store.get('rentang', '["",""]')) } catch { return ['', ''] } })
  const [samar, setSamarState] = useState(() => store.get('samar', '0') === '1')
  const [gelapSistem, setGelapSistem] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  setSamar(samar) // dibaca money() di semua halaman
  const [mkt, setMktState] = useState(() => store.get('market', 'all'))
  const [collapsed, setCollapsedState] = useState(() => store.get('sidebar', '0') === '1')
  const [accounts, setAccounts] = useState(null)
  const [accountId, setAccountIdState] = useState(() => store.get('account', 'all'))
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [detail, setDetail] = useState(null)
  const [palette, setPalette] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const tema = theme === 'system' ? (gelapSistem ? 'dark' : 'light') : theme
  useEffect(() => {
    const q = matchMedia('(prefers-color-scheme: dark)'), f = () => setGelapSistem(q.matches)
    q.addEventListener('change', f)
    return () => q.removeEventListener('change', f)
  }, [])
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = tema
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())
  }, [tema])
  const balikTema = () => setTheme(tema === 'dark' ? 'light' : 'dark')
  const toggleSamar = () => { setSamarState(!samar); store.set('samar', samar ? '0' : '1') }
  const setRentang = (r) => { setRentangState(r); store.set('rentang', JSON.stringify(r)) }
  const setTheme = (t) => { setThemeState(t); store.set('theme', t) }
  const setAccountId = (id) => { setAccountIdState(id); store.set('account', id) }
  const changePeriod = (p) => { setPeriod(p); store.set('period', p) }
  const setMarket = (m) => { setMktState(m); store.set('market', m) }
  const setCollapsed = (c) => { setCollapsedState(c); store.set('sidebar', c ? '1' : '0') }

  useEffect(() => {
    const f = () => { setRoute(routeFromHash()); setDetail(null) }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  useEffect(() => {
    const k = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p) } }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  const [slideDir, setSlideDir] = useState('none')
  const go = (r) => {
    const a = NAV.findIndex((n) => n[0] === route), b = NAV.findIndex((n) => n[0] === r)
    setSlideDir(a < 0 || b < 0 || a === b ? 'none' : b > a ? 'left' : 'right')
    location.hash = `#/${r}`; window.scrollTo({ top: 0 })
  }
  // Geser kiri/kanan di HP untuk pindah tab (diabaikan di atas chart, chip, dan area yang bisa digulir menyamping)
  const touch = useRef(null)
  const onTouchStart = (e) => {
    const t = e.touches[0]
    touch.current = e.target.closest('canvas, svg, .recharts-wrapper, .no-scrollbar, .overflow-x-auto, input, select') ? null : { x: t.clientX, y: t.clientY }
  }
  const onTouchEnd = (e) => {
    if (!touch.current || detail) return
    const t = e.changedTouches[0], dx = t.clientX - touch.current.x, dy = t.clientY - touch.current.y
    touch.current = null
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return
    const i = NAV.findIndex((n) => n[0] === route)
    if (i < 0) return
    const j = dx < 0 ? i + 1 : i - 1
    if (j >= 0 && j < NAV.length) go(NAV[j][0])
  }

  useEffect(() => {
    if (DEMO_ONLY) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => { setSession(s); if (e === 'PASSWORD_RECOVERY') setRecovery(true) })
    return () => sub.subscription.unsubscribe()
  }, [])

  // muat semua akun yang tertaut, lalu gabungkan dalam USD
  const load = useCallback(async (quiet) => {
    setErr(null)
    if (demo) { const d = demoData(); setAccounts(accountsToUsd(d.accounts)); setData(d); return }
    if (!session) { setAccounts(null); setData(null); return }
    if (!quiet) setData(null)
    setRefreshing(true)
    try {
      const accs = await loadAccounts()
      const all = await loadAllData(accs)
      setAccounts(accountsToUsd(accs)); setData(all)
    } catch (e) { setErr(e.message) } finally { setRefreshing(false) }
  }, [session, demo])
  useEffect(() => { load() }, [load])
  const reload = () => load(true)

  const selected = accountId !== 'all' ? accounts?.find((a) => a.id === accountId) || null : null

  const ctx = useMemo(() => {
    if (!data || !accounts?.length) return null
    const scope = selected ? [selected] : accounts
    const ids = new Set(scope.map((a) => a.id))
    const inScope = (x) => ids.has(x.account_id)
    const account = selected || {
      id: 'all', name: accounts.length > 1 ? 'Semua akun' : accounts[0].name, broker: `${accounts.length} akun tertaut`, currency: 'USD',
      balance: accounts.reduce((s, a) => s + (+a.balance || 0), 0), equity: accounts.reduce((s, a) => s + (+a.equity || 0), 0),
      last_sync_at: accounts.map((a) => a.last_sync_at).filter(Boolean).sort()[0] || null,
      is_real: accounts.some((a) => a.is_real), login: null, server: '', leverage: null,
    }
    const cashflows = data.cashflows.filter(inScope).sort((a, b) => new Date(a.time) - new Date(b.time))
    const accountTrades = data.trades.filter(inScope).sort((a, b) => new Date(a.close_time) - new Date(b.close_time))
    const curve = buildCurve(accountTrades, cashflows)
    const before = new Map()
    let bal = 0
    const ev = [...cashflows.map((c) => ({ t: c.time, a: +c.amount })), ...accountTrades.map((t) => ({ t: t.close_time, a: +t.net_pnl, id: t.position_id }))].sort((x, y) => new Date(x.t) - new Date(y.t))
    for (const e of ev) { if (e.id != null) before.set(e.id, bal); bal += e.a }
    for (const t of accountTrades) { t.balance_before = before.get(t.position_id); t.market = marketOf(t.symbol) }
    const marketCounts = { all: accountTrades.length }
    for (const t of accountTrades) marketCounts[t.market] = (marketCounts[t.market] || 0) + 1
    const allTrades = mkt === 'all' ? accountTrades : accountTrades.filter((t) => t.market === mkt)
    const [from, to] = periodRange(period, ...rentang)
    const inRange = (iso) => { const ts = +new Date(iso); return (!from || ts >= from) && (!to || ts < to) }
    const trades = allTrades.filter((t) => inRange(t.close_time))
    // tag dihitung per akun (pola martingale/revenge hanya bermakna di dalam satu akun)
    const tags = new Map()
    for (const a of scope) for (const [k, v] of computeTags(accountTrades.filter((t) => t.account_id === a.id), data.sltp.filter((l) => l.account_id === a.id))) tags.set(k, v)
    const linked = accounts.map((a) => {
      const ts = data.trades.filter((t) => t.account_id === a.id && inRange(t.close_time) && (mkt === 'all' || marketOf(t.symbol) === mkt))
      return { ...a, n: ts.length, net: ts.reduce((s, t) => s + +t.net_pnl, 0), wins: ts.filter((t) => t.net_pnl > 0).length,
        markets: [...new Set(data.trades.filter((t) => t.account_id === a.id).map((t) => marketOf(t.symbol)))] }
    })
    return {
      account, accounts, linked, selected, accountTrades, allTrades, trades, curve, cashflows,
      positions: data.positions.filter(inScope), runs: data.runs.filter(inScope),
      periodCashflows: cashflows.filter((c) => inRange(c.time)), period, market: mkt, setMarket, marketCounts, range: [from, to],
      s: summarize(trades), pm: periodMetrics(curve, from, to), tags, accountId: account.id,
      dna: traderDNA(trades, tags), sltp: data.sltp,
    }
  }, [data, accounts, selected, period, mkt, rentang]) // eslint-disable-line react-hooks/exhaustive-deps

  if (route.startsWith('p/')) {
    const token = route.slice(2)
    return <PublicProfile token={token} demoData={token === 'demo' ? demoPublicProfile() : null} />
  }
  if (session === undefined && !demo) return <div className="min-h-dvh" />
  if (recovery && session) return <SetPassword onDone={() => setTimeout(() => { setRecovery(false); history.replaceState(null, '', location.pathname + '#/ringkasan') }, 2500)} />
  if (!session && !demo) return <Login onDemo={() => { setDemo(true); history.replaceState(null, '', '?demo#/ringkasan') }} />

  const signOut = async () => {
    if (DEMO_ONLY) return
    if (demo) { setDemo(false); setAccounts(null); setData(null); history.replaceState(null, '', location.pathname); return }
    await supabase.auth.signOut()
  }
  const openTrade = (t, list) => setDetail({ t, list: list || ctx.trades })
  const cur = route === 'akun' ? ACCOUNT_ROUTE : NAV.find((n) => n[0] === route) || NAV[0]
  const Page = cur[3]
  const di = detail ? detail.list.findIndex((x) => x.position_id === detail.t.position_id) : -1
  const account = ctx?.account
  const initial = (account?.name || 'T').trim()[0]?.toUpperCase()
  const accOptions = accounts ? [...(accounts.length > 1 ? [['all', `Semua akun (${accounts.length})`]] : []), ...accounts.map((a) => [a.id, a.name])] : []
  const accValue = selected ? selected.id : accounts?.length > 1 ? 'all' : accounts?.[0]?.id
  const pakaiPeriode = cur[4], pakaiPasar = cur[4] || route === 'kalender'
  const pasarOptions = MARKETS.map(([id, l]) => [id, `${id === 'all' ? 'Semua pasar' : l}${ctx ? ` (${ctx.marketCounts[id] || 0})` : ''}`])
  const navBtn = (on) => `group relative w-full flex items-center gap-3 rounded-lg text-[14px] h-9 ${collapsed ? 'justify-center' : 'px-3'} ${on ? 'nav-on font-semibold' : 'text-muted hover:text-ink hover:bg-raised/60'}`
  const Tip = ({ children }) => collapsed ? <span className="pointer-events-none absolute left-full ml-2 px-2 py-1 rounded-md bg-raised border border-line text-[12.5px] text-ink whitespace-nowrap opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 z-50">{children}</span> : null

  return (
    <div className={`geser min-h-dvh ${collapsed ? 'md:pl-[60px]' : 'md:pl-[196px]'}`}>
      {/* Menu samping (layar lebar) */}
      <aside className={`no-print hidden md:flex fixed inset-y-0 left-0 z-40 flex-col border-r border-line bg-bg py-3 ${collapsed ? 'w-[60px] px-2' : 'w-[196px] px-3'}`}>
        <div className={`flex items-center mb-3 h-9 ${collapsed ? 'justify-center' : 'gap-2.5 px-1.5'}`}>
          <img src="icon.svg" className="w-8 h-8 rounded-lg" alt="" />
          {!collapsed && <div className="min-w-0"><div className="font-bold leading-tight text-[16px]" style={{ fontStretch: '110%' }}>Jurnal</div>{demo && <div className="text-[12px] text-warn">Data contoh</div>}</div>}
        </div>
        <nav aria-label="Halaman" className="space-y-0.5">
          {NAV.map(([id, label, icon]) => (
            <button key={id} onClick={() => go(id)} aria-current={route === id ? 'page' : undefined} className={navBtn(route === id)}>
              <Icon d={icon} className={`w-5 h-5 shrink-0 ${route === id ? 'text-accent' : ''}`} />{!collapsed && label}<Tip>{label}</Tip>
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-0.5">
          {account && !collapsed && (
            <div className="px-3 pb-3 text-[12.5px] leading-snug text-muted">
              <span className="flex items-center gap-2 text-ink"><span className={`w-2 h-2 rounded-full shrink-0 ${syncTone(account.last_sync_at)}`} />Sinkron {ago(account.last_sync_at)}</span>
              <span className="text-faint block mt-0.5">Otomatis tiap 15 menit</span>
            </div>
          )}
          {!collapsed && <div className="px-1 pb-2"><div className="seg w-full [&>button]:flex-1 [&>button]:!px-1" role="group" aria-label="Tema">{TEMA.map(([id, l]) => <button key={id} data-on={theme === id} aria-pressed={theme === id} onClick={() => setTheme(id)}>{l}</button>)}</div></div>}
          <button onClick={() => go('akun')} aria-current={route === 'akun' ? 'page' : undefined} className={navBtn(route === 'akun')}><Icon d={I.user} className="w-5 h-5 shrink-0" />{!collapsed && 'Akun'}<Tip>Akun dan pengaturan</Tip></button>
          <button onClick={() => setCollapsed(!collapsed)} className={navBtn(false)} aria-label={collapsed ? 'Lebarkan menu' : 'Ciutkan menu'}><Icon d={I.collapse} className={`w-5 h-5 shrink-0 ${collapsed ? 'rotate-180' : ''}`} />{!collapsed && 'Ciutkan'}</button>
        </div>
      </aside>

      {/* Bilah atas (layar lebar): judul, lalu satu baris penyaring untuk seluruh halaman */}
      <div className="no-print hidden md:block sticky top-0 z-30 bg-bg border-b border-line">
        <div className="max-w-[1760px] mx-auto px-5 h-[52px] flex items-center gap-2 max-lg:px-3 max-lg:gap-1.5">
          <h1 className="text-[17px] font-bold mr-auto max-lg:hidden" style={{ fontStretch: '108%' }}>{cur[1]}</h1>
          {pakaiPasar && <div className="seg hidden lg:inline-flex" role="group" aria-label="Pasar">{MARKETS.map(([id, l]) => <button key={id} data-on={mkt === id} disabled={id !== 'all' && ctx && !ctx.marketCounts[id]} onClick={() => setMarket(id)}>{id === 'all' ? 'Semua' : l}</button>)}</div>}
          {pakaiPasar && <Pilih className="lg:hidden" label="Pasar" value={mkt} onChange={setMarket} options={pasarOptions} />}
          {pakaiPeriode && <Pilih label="Periode" value={period} onChange={changePeriod} options={PERIODE} />}
          {pakaiPeriode && period === 'custom' && <Tanggal v={rentang} onChange={setRentang} />}
          {accounts?.length > 1 && <Pilih className="max-w-[210px] max-lg:max-w-[120px]" label="Akun" value={accValue} onChange={setAccountId} options={accOptions} />}
          <button onClick={toggleSamar} aria-pressed={samar} className="chip h-[34px] !px-2" aria-label={samar ? 'Tampilkan nominal' : 'Sembunyikan nominal'} title={samar ? 'Tampilkan nominal' : 'Sembunyikan nominal'}><Icon d={samar ? I.eyeoff : I.eye} className="w-[18px] h-[18px]" /></button>
          <button onClick={balikTema} className="chip h-[34px] !px-2" aria-label={tema === 'dark' ? 'Pakai tema terang' : 'Pakai tema gelap'} title={tema === 'dark' ? 'Pakai tema terang' : 'Pakai tema gelap'}><Icon d={tema === 'dark' ? I.sun : I.moon} className="w-[18px] h-[18px]" /></button>
          <button onClick={() => setPalette(true)} className="chip h-[34px] !px-2 flex items-center gap-2" aria-label="Cari trade atau halaman" title="Cari (Ctrl K)"><Icon d={I.search} className="w-[18px] h-[18px]" /><span className="hidden xl:inline text-[12.5px]">Ctrl K</span></button>
          {!demo && account && <button onClick={reload} className="chip h-[34px] !px-2" aria-label="Muat ulang" title={`Sinkron terakhir ${ago(account.last_sync_at)}`}><Icon d={I.refresh} className={`w-[18px] h-[18px] ${refreshing ? 'animate-spin' : ''}`} /></button>}
        </div>
      </div>

      {/* Kepala HP (ikut tergulir) */}
      <div className="no-print px-4 safe-t md:hidden flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold leading-tight" style={{ fontStretch: '108%' }}>{cur[1]}</h1>
          {account && <div className="text-[12.5px] text-muted flex items-center gap-1.5 whitespace-nowrap"><span className={`w-2 h-2 rounded-full shrink-0 ${syncTone(account.last_sync_at)}`} />{demo ? 'Data contoh' : ago(account.last_sync_at)}</div>}
        </div>
        <div className="flex items-center shrink-0">
          <button onClick={toggleSamar} aria-pressed={samar} className="w-10 h-11 rounded-lg text-muted active:bg-raised grid place-items-center" aria-label={samar ? 'Tampilkan nominal' : 'Sembunyikan nominal'}><Icon d={samar ? I.eyeoff : I.eye} className="w-[21px] h-[21px]" /></button>
          <button onClick={balikTema} className="w-10 h-11 rounded-lg text-muted active:bg-raised grid place-items-center" aria-label={tema === 'dark' ? 'Pakai tema terang' : 'Pakai tema gelap'}><Icon d={tema === 'dark' ? I.sun : I.moon} className="w-[21px] h-[21px]" /></button>
          <button onClick={() => setPalette(true)} className="w-10 h-11 rounded-lg text-muted active:bg-raised grid place-items-center" aria-label="Cari"><Icon d={I.search} className="w-[22px] h-[22px]" /></button>
          {!demo && account && <button onClick={reload} className="w-10 h-11 rounded-lg active:bg-raised text-muted grid place-items-center" aria-label="Muat ulang"><Icon d={I.refresh} className={`w-[22px] h-[22px] ${refreshing ? 'animate-spin' : ''}`} /></button>}
          <button onClick={() => go('akun')} className={`w-9 h-9 rounded-lg grid place-items-center text-[14px] font-semibold border ${route === 'akun' ? 'border-accent text-ink' : 'border-line text-muted'}`} aria-label="Akun dan pengaturan">{initial}</button>
        </div>
      </div>

      <header className="no-print md:hidden sticky top-0 z-30 bg-bg border-b border-line">
        <nav aria-label="Halaman" className="px-2 pt-2">
          <div className="grid grid-cols-5 relative">
            <span aria-hidden className="absolute bottom-0 h-[3px] bg-accent transition-transform duration-200 ease-out"
              style={{ width: '20%', transform: `translateX(${Math.max(0, NAV.findIndex((n) => n[0] === route)) * 100}%)`, opacity: route === 'akun' ? 0 : 1 }} />
            {NAV.map(([id, label, icon]) => (
              <button key={id} onClick={() => go(id)} aria-current={route === id ? 'page' : undefined} className={`flex flex-col items-center gap-1 pt-1.5 pb-2.5 text-[12px] ${route === id ? 'text-ink font-semibold' : 'text-muted'}`}>
                <Icon d={icon} className={`w-[22px] h-[22px] ${route === id ? 'text-accent' : ''}`} />{label}
              </button>
            ))}
          </div>
        </nav>
      </header>
      {pakaiPasar && (
        <div className="no-print md:hidden grid grid-flow-col auto-cols-fr gap-2 px-3 pt-2.5">
          {pakaiPeriode && <Pilih className="flex-1" label="Periode" value={period} onChange={changePeriod} options={PERIODE} />}
          <Pilih className="flex-1" label="Pasar" value={mkt} onChange={setMarket} options={MARKETS.map(([id, l]) => [id, id === 'all' ? 'Semua pasar' : l])} />
          {accounts?.length > 1 && <Pilih className="flex-1" label="Akun" value={accValue} onChange={setAccountId} options={accOptions.map(([id, l]) => [id, id === 'all' ? 'Semua akun' : l])} />}
        </div>
      )}

      {pakaiPeriode && period === 'custom' && <div className="no-print md:hidden flex gap-2 px-3 pt-2 [&>*]:flex-1"><Tanggal v={rentang} onChange={setRentang} /></div>}

      <main key={`${route}${samar}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} className={`max-w-[1760px] mx-auto px-3 md:px-5 pt-3 md:pt-4 pb-20 ${slideDir === 'none' ? '' : `page-in-${slideDir}`}`}>
        {err && <div className="card p-4 mb-4 text-sm text-down">Data tidak bisa dimuat ({err}). Periksa koneksi lalu <button className="underline" onClick={() => load()}>muat ulang</button>.</div>}
        {accounts && accounts.length === 0 ? (
          <div className="card"><Empty title="Belum ada akun tersambung">Jalankan sync (lihat panduan). Setelah sync pertama selesai, akun dan riwayat trade muncul di sini otomatis.</Empty>
            <div className="text-center pb-6"><button onClick={signOut} className="text-sm text-muted underline">Keluar</button></div></div>
        ) : !ctx ? (
          <div className="space-y-4">
            <Skeleton className="h-36 max-w-[560px]" />
            <Skeleton className="h-24" />
            <div className="grid md:grid-cols-3 gap-4"><Skeleton className="h-80 md:col-span-2" /><Skeleton className="h-80" /></div>
          </div>
        ) : (
          <Page ctx={{ ...ctx, openTrade, go, setAccountId, theme, setTheme, signOut, demo }} />
        )}
      </main>

      {palette && ctx && (
        <CommandPalette trades={ctx.accountTrades} cur="USD" nav={NAV} onClose={() => setPalette(false)}
          onGo={(r) => { setPalette(false); go(r) }}
          onTrade={(t) => { setPalette(false); setDetail({ t, list: ctx.accountTrades }) }}
          onMarket={(m) => { setPalette(false); setMarket(m) }} />
      )}

      {detail && ctx && (
        <TradeDetail
          t={detail.t} cur="USD" accountId={demo ? null : detail.t.account_id} tags={ctx.tags.get(detail.t.position_id)} tema={tema} log={ctx.sltp.filter((l) => l.position_id === detail.t.position_id && l.account_id === detail.t.account_id)}
          onClose={() => setDetail(null)}
          onPrev={di > 0 ? () => setDetail({ ...detail, t: detail.list[di - 1] }) : null}
          onNext={di >= 0 && di < detail.list.length - 1 ? () => setDetail({ ...detail, t: detail.list[di + 1] }) : null}
        />
      )}
    </div>
  )
}

