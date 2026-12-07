// Menghapus laporan melalui Edge Function dan menyegarkan stok serta daftar laporan.
import type { Dispatch, SetStateAction } from 'react'
import { currentInventoryQuantity } from '@/app/features/sarpras/perhitungan-stok-inventaris'
import { edgeFunctionErrorMessage } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import { supabase } from '@/lib/supabase'
import type { Role } from '@/app/types/data-akun-pengelola'
import type { PrototypeData } from '@/app/types/data-aplikasi'
import type { InventoryItem } from '@/app/types/tipe-data-inventaris-dan-alur'

type DeletionProfile = { role: Role } | null

export function useDamageTicketDeletionActions({
  data,
  profile,
  setData,
  setInventoryItems,
  announce,
}: {
  data: PrototypeData
  profile: DeletionProfile
  setData: Dispatch<SetStateAction<PrototypeData>>
  setInventoryItems: Dispatch<SetStateAction<InventoryItem[]>>
  announce: (message: string) => void
}) {
  // Hapus hanya lewat Edge Function agar validasi Admin, audit, dan pembersihan Storage berjalan di server.
  async function deleteTickets(ticketIds: string[], reason: string, confirmation: string) {
    if (!supabase || profile?.role !== 'admin' || ticketIds.length === 0) {
      announce('Hanya Admin yang dapat menghapus laporan kerusakan.')
      return false
    }
    const ticketsToDelete = data.tickets.filter((ticket) => ticketIds.includes(ticket.id))
    if (ticketsToDelete.length !== ticketIds.length) {
      announce('Sebagian laporan yang dipilih sudah tidak tersedia. Muat ulang daftar lalu coba lagi.')
      return false
    }
    const { data: deletionResult, error } = await supabase.functions.invoke('admin-delete-damage-tickets', {
      body: { ticketIds, reason, confirmation },
    })
    if (error || !deletionResult) {
      announce(error ? await edgeFunctionErrorMessage(error, 'Penghapusan gagal.') : 'Penghapusan tidak mendapat konfirmasi dari Supabase.')
      return false
    }
    // Hasil file dibersihkan terpisah dari penghapusan baris, jadi kegagalan Storage dilaporkan tersendiri.
    const cleanupErrors = Array.isArray(deletionResult.cleanupErrors) ? deletionResult.cleanupErrors as string[] : []
    if (Number(deletionResult.deletedCount) > 0) {
      setData((previous) => ({ ...previous, tickets: previous.tickets.filter((ticket) => !ticketIds.includes(ticket.id)) }))
    }
    if (cleanupErrors.length === 0 && Number(deletionResult.removedPhotos ?? 0) + Number(deletionResult.removedReports ?? 0) === 0 && (Number(deletionResult.photoPaths ?? 0) + Number(deletionResult.reportPaths ?? 0)) > 0) {
      cleanupErrors.push('Supabase tidak mengonfirmasi penghapusan file. Jalankan ulang pembersihan dari audit.')
    }
    // Trigger penghapusan dapat mengubah stok rusak; ambil ulang inventaris agar angka di UI mengikuti database.
    const { data: inventoryRows, error: inventoryError } = await supabase.from('room_inventory_items').select('*').order('name')
    if (inventoryError) cleanupErrors.push(`Dataset barang tidak dapat diperbarui: ${inventoryError.message}`)
    else setInventoryItems((inventoryRows ?? []).map((item) => ({
      id: item.id, roomId: item.room_id, name: item.name, quantity: item.quantity,
      currentQuantity: currentInventoryQuantity(item.quantity, item.active_damaged_quantity, item.active_loaned_quantity ?? 0),
      activeDamagedQuantity: item.active_damaged_quantity, activeLoanedQuantity: item.active_loaned_quantity ?? 0,
      minimumStock: item.minimum_stock ?? 0, isActive: item.is_active,
    })))

    if (cleanupErrors.length > 0) {
      announce(`${Number(deletionResult.deletedCount ?? 0)} laporan dihapus, tetapi sebagian foto atau PDF gagal dibersihkan. Coba ulangi pembersihan dari audit atau periksa log Edge Function.`)
    } else {
      announce(deletionResult.message ?? `${Number(deletionResult.deletedCount ?? 0)} laporan kerusakan berhasil dihapus.`)
    }
    return true
  }

  return { deleteTickets }
}
