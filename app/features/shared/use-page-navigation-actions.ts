// Menangani perpindahan halaman, pembersihan state saat keluar, dan delegasi penghapusan booking arsip.
import type { Dispatch, SetStateAction } from 'react'
import { supabase } from '@/lib/supabase'
import type { PrototypeData } from '@/app/types/data-aplikasi'
import type { InventoryItem } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { SidebarView } from '@/app/components/navigasi-samping'

type DeleteArchivedHistory = (kind: 'booking', ids: string[]) => Promise<boolean>

export function usePageNavigationActions({
  setView,
  setMobileNavOpen,
  setData,
  setInventoryItems,
  deleteArchivedHistory,
}: {
  setView: Dispatch<SetStateAction<SidebarView>>
  setMobileNavOpen: Dispatch<SetStateAction<boolean>>
  setData: Dispatch<SetStateAction<PrototypeData>>
  setInventoryItems: Dispatch<SetStateAction<InventoryItem[]>>
  deleteArchivedHistory: DeleteArchivedHistory
}) {
  // Tutup navigasi mobile setelah halaman tujuan dipilih.
  function changeView(nextView: SidebarView) {
    setView(nextView)
    setMobileNavOpen(false)
  }

  // Akhiri sesi Supabase dan bersihkan state halaman agar data akun sebelumnya tidak tertinggal.
  async function signOut() {
    if (!supabase) return
    await supabase.auth.signOut()
    setData({ role: 'guru', rooms: [], tickets: [], bookings: [], accounts: [] })
    setInventoryItems([])
    setView('dashboard')
  }

  async function deleteBookings(bookingIds: string[]) {
    return deleteArchivedHistory('booking', bookingIds)
  }

  return { changeView, signOut, deleteBookings }
}
