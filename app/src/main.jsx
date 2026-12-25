import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { registerSW } from 'virtual:pwa-register'

// Versi baru langsung dipakai: periksa saat dibuka, tiap 30 menit, dan saat aplikasi dibuka lagi; halaman memuat ulang sendiri.
registerSW({
  immediate: true,
  onRegisteredSW(_, r) {
    if (!r) return
    const cek = () => { if (navigator.onLine) r.update().catch(() => {}) }
    setInterval(cek, 30 * 60e3)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') cek() })
  },
})

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
