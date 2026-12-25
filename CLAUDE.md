# CLAUDE.md — konteks proyek untuk AI

Baca file ini dulu sebelum mengubah apa pun. Isinya: arsitektur, keputusan desain, aturan keamanan, dan hal yang TIDAK ada di repo.

## Apa ini
Jurnal trading pribadi milik Richi, **read-only**, yang tersinkron otomatis dari akun MT5 (Exness, akun cent / USC).
- Catatan per trade dibuat otomatis. Sengaja **tidak ada kolom input**, mirip setra.id.
- Ada chart otomatis per trade dan skor **Trader DNA** (5 dimensi, grade A–E) sebagai pengganti saran trading.
- Web + PWA (HP) berjalan dari satu codebase yang sama.

## Arsitektur
```
MT5 ──> sync-agent (Python). Utama: GitHub Actions Windows (.github/workflows/sync.yml),
        dipicu cron-job.org tiap 15 menit + cadangan schedule tiap jam.
        Cadangan: laptop (Task Scheduler)
                              │  REST (PostgREST upsert on_conflict)
                              ▼
                        Supabase (Postgres + Auth + RLS)
                              ▲
                              │  supabase-js
                        app/ (React PWA) ──> Netlify (jurnal-trading-saya.netlify.app)
```
- Trade yang dibuka dari HP saat laptop mati tetap tercatat: sync berikutnya membaca riwayat deal MT5.
- Login MT5 memakai **investor password (read-only)**. Mode cloud: dari GitHub Secrets (`MT5_LOGIN`, `MT5_SERVER`, `MT5_PASSWORD`, `SUPABASE_EMAIL`, `SUPABASE_PASSWORD`) lewat env; mode laptop: Windows Credential Manager (`keyring`). Fungsi `secret()` di sync_agent.py: env dulu, lalu keyring.
- Repo **public** (supaya menit Actions gratis). Jangan pernah mencetak saldo/nomor akun di luar nilai secret (otomatis disamarkan), dan jangan commit data pribadi.
- State sync (`state.json`: offset, last_sync, sltp_seen, charted) di mode cloud disimpan lewat actions/cache (`.jurnal-state`). Bila hilang, sync berikutnya otomatis full.
- Telegram tidak dipakai di mode cloud (sesuai keinginan Richi: cukup dashboard).
- **Akun kedua: Binance USDⓈ-M Futures** (mode One-way). Sync = Supabase Edge Function `supabase/functions/binance-sync` (logika murni di `lib.ts`), dipanggil `pg_cron` job `binance-sync` tiap 15 menit lewat `pg_net` dengan header `x-region: ap-southeast-1` (Binance memblokir IP AS, jadi BUKAN GitHub Actions) dan `x-cron-secret` (nilai di tabel `app_secrets`, RLS tanpa policy). Secrets function: `BINANCE_API_KEY`, `BINANCE_API_SECRET` (read-only). Akun: `server='Binance-USDM'`, currency `USDT`. Tiket fill = hash simbol 12 bit·2^40 + trade id (< 2^52); funding disimpan di `deals` type=11 dengan tiket ≥ 2^52 lalu dijumlahkan ke `trades.swap`; posisi hasil flip memakai id negatif. Riwayat API hanya ~3 bulan → cashflow tiket 1 = "saldo awal (perkiraan)". State di tabel `sync_state`. pips null untuk crypto (UI memakai % harga). Deploy function lewat Supabase MCP `deploy_edge_function` (verify_jwt=false). Panduan: `PANDUAN-BINANCE.md`.

## Struktur
| Path | Isi |
|---|---|
| `sync-agent/reconstruct.py` | Murni (tanpa MT5): deal → trade. `pip_size`, `value_per_price`, risk/R, close_reason, source |
| `sync-agent/price_context.py` | Murni: pilih timeframe chart, MAE/MFE, exit efficiency, tren EMA50 |
| `sync-agent/sync_agent.py` | Loop utama: MT5 → Supabase. Flag `--full` (sinkron ulang semua deal), `--rechart` (hitung ulang chart dan MAE/MFE) |
| `sync-agent/telegram_*.py` | Rapor mingguan/bulanan ke Telegram (opsional) |
| `sync-agent/install_task.ps1` | Mendaftarkan Task Scheduler |
| `app/src/App.jsx` | Shell, auth, hash routing. **Semua akun dimuat sekaligus (`loadAllData`) dan dikonversi ke USD** (USC÷100, USDT=1; `usdRate` di data.js). Default tampilan = gabungan semua akun (`accountId='all'`). Layar lebar: menu samping hanya untuk halaman; pasar, periode, dan akun ada di SATU baris bilah atas. HP: tab atas + swipe (dock melayang sengaja dihapus) dan satu baris tiga kotak pilih |
| `app/src/pages/Overview.jsx` | Ringkasan padat: 12 angka utama (dengan pembanding periode sebelumnya), tabel akun, posisi terbuka, rekaman, rincian untung/rugi, kalender + trade hari terpilih, 14 trade terakhir, DNA, dan 9 tabel hasil per kelompok |
| `app/src/components/` | `Rekaman.jsx` (garis kumulatif + batang harian, satu sumbu waktu, tanpa setoran), `TradeTable.jsx` (daftar `KOLOM` + susunan `SET`; tambah kolom baru di sana), `TradeRow` untuk HP, `GroupBars.jsx` (tabel kelompok + batang dua arah), `Calendar.jsx` (`ringkas` untuk ringkasan), `CommandPalette.jsx` (Ctrl/⌘+K), `icons.jsx` |
| `app/src/lib/markets.js` | Klasifikasi simbol → `gold` (XAU), `forex`, `crypto`, selain itu `other` (hanya ikut di "Semua"). Richi hanya mau 3 pasar ini; indeks sengaja tidak ada |
| `app/src/pages/` | Ringkasan, Kalender, Trade, Analitik, Rapor, Akun, Login, SetPassword, PublicProfile (`#/p/<token>`) |
| `app/src/lib/` | `data.js` (query Supabase), `stats.js`, `dna.js`, `sim.js`, `reports.js`, `bars.js`, `csv.js` (unduh CSV), `format.js` (`setSamar` = sembunyikan nominal) |

Stack app: React 19, Vite 8, Tailwind v4, vite-plugin-pwa, recharts, lightweight-charts v5 (lazy, `localization.locale='en-US'`). Tema memakai CSS variables + `data-theme`. PWA memperbarui diri: `main.jsx` memeriksa versi baru saat dibuka, tiap 30 menit, dan saat aplikasi dibuka lagi, lalu memuat ulang.

### Aturan tampilan (desain ulang 23 Des 2026)
- Huruf: hanya Archivo (sumbu lebar: melebar `.angka` untuk angka utama, merapat `.tabel` untuk tabel). Minimum 11,5 px.
- Hijau toska `--up` dan merah bata `--down` HANYA untuk untung/rugi dan status; biru `--accent` untuk navigasi, pilihan, dan garis kumulatif. Pasangan warna sudah lolos uji buta warna di tema gelap dan terang; arah selalu ditandai juga dengan +/− dan posisi terhadap garis nol.
- Richi tidak suka tampilan norak, TETAPI juga tidak mau informasi dikurangi atau tampilan longgar (26 Des 2026). Jadi: padat dan lengkap, tenang di warna. Jangan menghapus angka, kolom, atau panel tanpa persetujuannya.
- Warna untung/rugi dipakai di angka hasil, daftar, kalender, dan grafik; angka lain netral, kuning `--warn` untuk hal yang perlu perhatian (tanpa SL, catatan pelanggaran).
- Tema: Gelap, Terang, Otomatis (ikut perangkat). Pilihan di menu samping, tombol cepat di bilah atas dan kepala HP, juga halaman Akun. Setiap perubahan warna wajib dicek di dua tema.
- Panel datar bergaris tipis, tanpa bayangan, gradien, cahaya, atau animasi masuk. Gerak hanya untuk pindah tab dan membuka lembar.
- Arah Buy/Sell ditulis netral (bukan hijau/merah) supaya tidak tertukar dengan untung/rugi.

## Database Supabase (project `nhbyarsjourxjxtigmrb`)
Tabel: `accounts`, `deals`, `trades`, `cashflows`, `open_positions`, `position_sltp_log`, `account_snapshots`, `sync_runs`, `trade_bars`, `share_links`, `sync_state`, `app_secrets`. Ada juga RPC `public_profile(p_token)` (SECURITY DEFINER, di-grant ke anon; warning advisor-nya disengaja).
- Semua tabel memakai RLS `user_id = auth.uid()`.
- Kunci upsert:
  - `accounts(user_id,login,server)`
  - `deals` / `cashflows` / `open_positions`: `(account_id,ticket)`
  - `trades(account_id,position_id)`
  - `trade_bars(account_id,position_id,kind)`
  - `share_links(account_id)`
- Migrasi yang sudah diterapkan: `init_journal_schema`, `stage2_price_context`, `stage4_public_profile`, `binance_sync` (sync_state, app_secrets, RPC `binance_opening_balance_inputs`, ekstensi pg_cron + pg_net). SQL lengkapnya ada di dashboard Supabase (Database → Migrations), belum disalin ke repo.

## Aturan perhitungan (jangan diubah tanpa alasan)
- Waktu disimpan dalam UTC. Offset server broker dikoreksi otomatis (Exness = UTC+0).
- Pip: XAU = 0.1, XAG = 0.01, simbol lain = point×10 bila digits 3/5.
- Nilai per satuan harga diambil dari profit trade itu sendiri (`|profit| / |close−open|`). Ini wajib untuk akun cent karena `tick_value` bisa 0.
- Risk = |open − SL| × nilai per harga; R = net / risk.
- Bila trade ditutup oleh TP/SL tapi level TP/SL tidak tercatat, harga eksekusi dipakai sebagai level tersebut.

## Keamanan — wajib
- Jangan pernah meminta, menulis, atau meng-commit password (MT5 maupun Supabase).
- `sync-agent/config.toml` dan `app/.env` hanya ada di laptop (di-gitignore). Templatenya: `config.example.toml` dan `.env.example`. Anon key Supabase memang publik; keamanan data dijaga oleh RLS.
- Operasi destruktif di database (delete/drop) dijalankan atau disetujui sendiri oleh Richi.

## Yang tidak ada di repo
| Item | Alasan | Cara mendapatkannya |
|---|---|---|
| `config.toml` | Data akun pribadi | Salin dari `config.example.toml` |
| `app/.env` | Konfigurasi lokal | Salin dari `.env.example` (isinya sama) |
| `node_modules/`, `app/dist/` | Hasil build | `npm install` dan `npm run build` |
| Password | Rahasia | Windows Credential Manager, lewat `setup_credentials.py` |

## Deploy
- App: `cd app && npm install && npm run build`, lalu unggah `app/dist` ke Netlify (manual). `netlify.toml` sudah siap bila situs disambungkan ke repo ini, sehingga tiap push ke main terbit sendiri.
- **Hemat kredit Netlify:** paket gratis 300 kredit per bulan (periode mulai tanggal 3), tiap rilis produksi 15 kredit. Kredit habis = rilis ditolak, dan situs bisa dijeda. Kumpulkan perubahan, uji lokal, baru rilis sekali. Bila situs disambungkan ke repo, setiap push memakan 15 kredit.
- Sync cloud: lihat `PANDUAN-CLOUD.md` (secrets, cron-job.org, mode full/rechart lewat Run workflow).
- Sync laptop (cadangan): lihat `PANDUAN-SETUP.md`. Copy di laptop: `C:\Users\USER\Documents\JurnalTrading`.

## Status & ide berikutnya
- Tahap 1–4 selesai; desain ulang tampilan 23 Des 2026.
- Sync tahan gangguan sejak 23 Des 2026: login MT5 dan Supabase diulang otomatis (`hubungkan_mt5`, `http`), pemasangan MT5 sampai 3 percobaan. Uji: `python -m unittest discover -s sync-agent/tests` (juga jalan di workflow Periksa kode).
- Ide yang belum diputuskan: versi multi-user, di mana orang lain cukup memasukkan akun MT5 dan sync berjalan di VPS. Jangan mulai tanpa konfirmasi Richi.
