// Menyimpan notifikasi halaman, menyediakan fungsi pengumuman, dan memperbarui waktu setiap 30 detik.
import { useEffect, useState } from 'react'

export function usePageFeedbackTimers() {
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(() => Date.now())

  // Jam aplikasi disegarkan berkala untuk label waktu relatif yang bergantung pada nilai now.
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(interval)
  }, [])

  // Notifikasi otomatis disembunyikan setelah jeda singkat dan timer dibersihkan saat pesan berubah.
  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 3200)
    return () => window.clearTimeout(timeout)
  }, [notice])

  function announce(message: string) {
    setNotice(message)
  }

  return { now, notice, announce }
}
