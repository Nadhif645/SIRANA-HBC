// Menyimpan halaman aktif dan status buka-tutup navigasi mobile.
import { useState } from 'react'
import type { SidebarView } from '@/app/components/navigasi-samping'

export function usePageNavigationState() {
  // Menjaga halaman aktif dan status menu mobile sebagai state navigasi bersama.
  const [view, setView] = useState<SidebarView>('dashboard')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  return { view, setView, mobileNavOpen, setMobileNavOpen }
}
