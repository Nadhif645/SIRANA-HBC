// Mengelola inventaris, pengaturan stok, dan alur rekomendasi serta penerimaan pengadaan.
import type { Dispatch, SetStateAction } from 'react'
import { supabase } from '@/lib/supabase'
import { useAppDialogs } from '@/app/dialog-provider'
import { currentInventoryQuantity } from '@/app/features/sarpras/perhitungan-stok-inventaris'
import { formatActionError } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import type { InventoryItem } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { ItemLoan } from '@/app/types/data-peminjaman-barang'
import type { InventoryStockChange, InventoryStockHistory, ProcurementRequest } from '@/app/types/data-pengadaan-dan-riwayat-stok'
import type { Role } from '@/app/types/data-akun-pengelola'

type InventoryProfile = { id: string; role: Role } | null

// Petakan respons RPC riwayat agar arsip, pemulihan, penghapusan, dan perubahan stok tampil konsisten.
function mapInventoryStockHistoryRow(row: Record<string, unknown>): InventoryStockHistory {
  return {
    id: Number(row.id), itemId: typeof row.item_id === 'string' ? row.item_id : null,
    itemName: String(row.item_name),
    // Membaca snapshot ruangan yang mungkin kosong pada catatan lama tanpa barang tertaut.
    roomName: typeof row.room_name === 'string' ? row.room_name : null,
    quantityBefore: Number(row.quantity_before), quantityAfter: Number(row.quantity_after),
    minimumStockBefore: Number(row.minimum_stock_before), minimumStockAfter: Number(row.minimum_stock_after),
    reason: String(row.reason), action: (row.action ?? 'stock_updated') as InventoryStockHistory['action'],
    actorId: typeof row.actor_id === 'string' ? row.actor_id : null, actorName: String(row.actor_name),
    actorRole: row.actor_role as InventoryStockHistory['actorRole'], occurredAt: String(row.occurred_at),
    isArchived: Boolean(row.is_archived), archivedAt: typeof row.archived_at === 'string' ? row.archived_at : null,
    archivedBy: typeof row.archived_by === 'string' ? row.archived_by : null,
    archiveReason: typeof row.archive_reason === 'string' ? row.archive_reason : null,
  }
}

export function useInventoryProcurementActions({
  profile,
  inventoryItems,
  setInventoryItems,
  setInventoryStockHistory,
  setInventoryStockHistoryError,
  setItemLoans,
  setProcurementRequests,
  announce,
}: {
  profile: InventoryProfile
  inventoryItems: InventoryItem[]
  setInventoryItems: Dispatch<SetStateAction<InventoryItem[]>>
  setInventoryStockHistory: Dispatch<SetStateAction<InventoryStockHistory[]>>
  setInventoryStockHistoryError: Dispatch<SetStateAction<string>>
  setItemLoans: Dispatch<SetStateAction<ItemLoan[]>>
  setProcurementRequests: Dispatch<SetStateAction<ProcurementRequest[]>>
  announce: (message: string) => void
}) {
  const dialogs = useAppDialogs()

  // Tambahkan barang beserta alasan ke riwayat stok melalui transaksi database.
  async function addInventoryItem(roomId: string, name: string, quantity: number) {
    if (!supabase || !profile || !['admin', 'sarpras'].includes(profile.role)) return false
    const reason = (await dialogs.prompt({
      title: 'Alasan penambahan barang',
      message: 'Alasan penambahan akan dicatat pada riwayat perubahan stok. Tuliskan alasan minimal 5 karakter.',
      inputLabel: 'Alasan penambahan, minimal 5 karakter',
      minLength: 5,
      minLengthMessage: 'Barang belum ditambahkan. Alasan harus berisi minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false

    const { data, error } = await supabase.rpc('add_inventory_item_with_history', {
      p_room_id: roomId,
      p_name: name,
      p_quantity: quantity,
      p_reason: reason,
    })
    const result = data as { item?: Record<string, unknown>; history?: Record<string, unknown> } | null
    const saved = result?.item
    const savedHistory = result?.history
    if (error || !saved || !savedHistory) {
      announce(error ? formatActionError(error, 'Barang gagal ditambahkan. Periksa nama barang dan ruangan.') : 'Ruangan tidak ditemukan. Muat ulang daftar ruangan lalu coba lagi.')
      return false
    }
    const item: InventoryItem = {
      id: String(saved.id), roomId: String(saved.room_id), name: String(saved.name), quantity: Number(saved.quantity),
      currentQuantity: currentInventoryQuantity(Number(saved.quantity), Number(saved.active_damaged_quantity), Number(saved.active_loaned_quantity ?? 0)),
      activeDamagedQuantity: Number(saved.active_damaged_quantity), activeLoanedQuantity: Number(saved.active_loaned_quantity ?? 0),
      minimumStock: Number(saved.minimum_stock ?? 0), isActive: Boolean(saved.is_active),
    }
    setInventoryItems((previous) => [...previous, item].sort((a, b) => a.name.localeCompare(b.name)))
    setInventoryStockHistory((previous) => [mapInventoryStockHistoryRow(savedHistory), ...previous])
    announce('Barang ditambahkan dan alasannya dicatat pada riwayat perubahan stok.')
    return true
  }

  // Simpan perubahan stok awal/minimum melalui RPC agar validasi dan riwayat dibuat di database.
  async function saveInventoryStockSettings(itemId: string, quantity: number, minimumStock: number) {
    if (!supabase || !profile || !['admin', 'sarpras', 'kepsek'].includes(profile.role)) return false
    const current = inventoryItems.find((item) => item.id === itemId)
    if (!current) return false
    const quantityChanged = quantity !== current.quantity
    const minimumChanged = minimumStock !== current.minimumStock
    if (!quantityChanged && !minimumChanged) {
      announce('Data tidak disimpan karena nilainya sama dengan data awal. Tidak ada perubahan.')
      return false
    }
    const reason = (await dialogs.prompt({
      title: 'Alasan perubahan pengaturan stok',
      message: 'Perubahan Qty awal dan/atau batas minimum akan masuk ke riwayat. Tuliskan alasan minimal 5 karakter.',
      inputLabel: 'Alasan perubahan, minimal 5 karakter',
      minLength: 5,
      minLengthMessage: 'Pengaturan stok belum disimpan. Alasan harus berisi minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false

    const { data: saved, error } = await supabase.rpc('save_inventory_stock_settings', {
      p_item_id: itemId,
      p_quantity: quantity,
      p_minimum_stock: minimumStock,
      p_reason: reason,
    })
    if (error || !saved) {
      announce(error ? formatActionError(error, 'Pengaturan stok gagal disimpan. Pastikan migration 0024 sudah dijalankan.') : 'Pengaturan stok tidak tersimpan.')
      return false
    }

    const historyRow = saved as Record<string, unknown>
    setInventoryItems((previous) => previous.map((item) => item.id === itemId ? {
      ...item,
      quantity: Number(historyRow.quantity_after),
      currentQuantity: currentInventoryQuantity(Number(historyRow.quantity_after), item.activeDamagedQuantity, item.activeLoanedQuantity),
      minimumStock: Number(historyRow.minimum_stock_after),
    } : item))
    setInventoryStockHistory((previous) => [{
      id: Number(historyRow.id), itemId: String(historyRow.item_id), itemName: String(historyRow.item_name),
      // Menyimpan snapshot ruangan dari hasil RPC ke state riwayat.
      roomName: typeof historyRow.room_name === 'string' ? historyRow.room_name : null,
      quantityBefore: Number(historyRow.quantity_before), quantityAfter: Number(historyRow.quantity_after),
      minimumStockBefore: Number(historyRow.minimum_stock_before), minimumStockAfter: Number(historyRow.minimum_stock_after),
      reason: String(historyRow.reason), action: (historyRow.action ?? 'stock_updated') as InventoryStockHistory['action'], actorId: typeof historyRow.actor_id === 'string' ? historyRow.actor_id : null,
      actorName: String(historyRow.actor_name), actorRole: historyRow.actor_role as InventoryStockHistory['actorRole'],
      occurredAt: String(historyRow.occurred_at), isArchived: Boolean(historyRow.is_archived),
      archivedAt: typeof historyRow.archived_at === 'string' ? historyRow.archived_at : null,
      archivedBy: typeof historyRow.archived_by === 'string' ? historyRow.archived_by : null,
      archiveReason: typeof historyRow.archive_reason === 'string' ? historyRow.archive_reason : null,
    }, ...previous])
    announce(quantityChanged && minimumChanged
      ? 'Qty awal dan batas minimum stok disimpan.'
      : quantityChanged ? 'Qty awal berhasil disimpan.' : 'Batas minimum stok disimpan.')
    return true
  }

  // Minta satu alasan, simpan perubahan ruangan secara atomik, lalu perbarui item dan riwayat.
  async function saveRoomInventorySettings(roomId: string, changes: InventoryStockChange[]) {
    if (!supabase || !profile || !['admin', 'sarpras', 'kepsek'].includes(profile.role)) return false
    const roomItems = inventoryItems.filter((item) => item.roomId === roomId && item.isActive)
    const seenItemIds = new Set<string>()
    for (const change of changes) {
      const current = roomItems.find((item) => item.id === change.itemId)
      if (!current || seenItemIds.has(change.itemId)) {
        announce('Sebagian barang sudah tidak tersedia atau bukan milik ruangan ini. Muat ulang dataset lalu coba lagi.')
        return false
      }
      seenItemIds.add(change.itemId)
      if (!Number.isInteger(change.quantity) || change.quantity < current.activeDamagedQuantity + current.activeLoanedQuantity
        || !Number.isInteger(change.minimumStock) || change.minimumStock < 0) {
        announce('Qty awal harus mencukupi jumlah barang rusak/dipinjam, dan stok minimum tidak boleh negatif.')
        return false
      }
    }
    const changedItems = changes.filter((change) => {
      const current = roomItems.find((item) => item.id === change.itemId)
      return current && (change.quantity !== current.quantity || change.minimumStock !== current.minimumStock)
    })
    if (changedItems.length === 0) {
      announce('Tidak ada perubahan pada ruangan ini. Data tidak disimpan.')
      return false
    }

    const reason = (await dialogs.prompt({
      title: 'Alasan perubahan inventaris ruangan',
      message: `Perubahan untuk ${changedItems.length} barang di ruangan ini akan dicatat satu per satu di riwayat. Tuliskan satu alasan untuk seluruh perubahan, minimal 5 karakter.`,
      inputLabel: 'Alasan perubahan, minimal 5 karakter',
      minLength: 5,
      minLengthMessage: 'Perubahan inventaris belum disimpan. Alasan harus berisi minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false

    const { data, error } = await supabase.rpc('save_room_inventory_stock_settings', {
      p_room_id: roomId,
      p_changes: changedItems.map((change) => ({
        item_id: change.itemId,
        quantity: change.quantity,
        minimum_stock: change.minimumStock,
      })),
      p_reason: reason,
    })
    const historyRows = data as Record<string, unknown>[] | null
    if (error || !historyRows || historyRows.length !== changedItems.length) {
      announce(error ? formatActionError(error, 'Perubahan inventaris gagal disimpan. Pastikan migration 0038 sudah dijalankan.') : 'Perubahan inventaris tidak tersimpan lengkap.')
      return false
    }

    const historyByItem = new Map(historyRows.map((row) => [String(row.item_id), row]))
    setInventoryItems((previous) => previous.map((item) => {
      const historyRow = historyByItem.get(item.id)
      if (!historyRow) return item
      const quantity = Number(historyRow.quantity_after)
      return {
        ...item,
        quantity,
        currentQuantity: currentInventoryQuantity(quantity, item.activeDamagedQuantity, item.activeLoanedQuantity),
        minimumStock: Number(historyRow.minimum_stock_after),
      }
    }))
    setInventoryStockHistory((previous) => [...historyRows.map(mapInventoryStockHistoryRow), ...previous])
    announce(`Perubahan untuk ${historyRows.length} barang berhasil disimpan dan dicatat di riwayat.`)
    return true
  }

  async function archiveInventoryItem(itemId: string) {
    if (!supabase || !profile || !['admin', 'sarpras', 'kepsek'].includes(profile.role)) return false
    const item = inventoryItems.find((entry) => entry.id === itemId)
    if (!item) return false
    const reason = (await dialogs.prompt({
      title: `Alasan mengarsipkan ${item.name}`,
      message: 'Alasan pengarsipan dicatat pada riwayat perubahan stok. Minimal 5 karakter.',
      inputLabel: 'Alasan pengarsipan', minLength: 5,
      minLengthMessage: 'Barang belum diarsipkan. Alasan minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false
    const { data: archived, error } = await supabase.rpc('set_inventory_item_archive', {
      p_item_id: itemId, p_archive: true, p_reason: reason,
    })
    if (error || !archived) {
      announce(error ? formatActionError(error, 'Barang tidak dapat diarsipkan. Selesaikan kerusakan atau peminjaman aktif terlebih dahulu.') : 'Barang tidak ditemukan atau masih memiliki kerusakan/peminjaman aktif.')
      return false
    }
    setInventoryItems((previous) => previous.map((entry) => entry.id === itemId ? { ...entry, isActive: false } : entry))
    setInventoryStockHistory((previous) => [mapInventoryStockHistoryRow(archived as Record<string, unknown>), ...previous])
    announce('Barang diarsipkan dan alasannya dicatat pada riwayat perubahan stok.')
    return true
  }

  async function restoreInventoryItem(itemId: string) {
    if (!supabase || !profile || !['admin', 'sarpras', 'kepsek'].includes(profile.role)) return false
    const item = inventoryItems.find((entry) => entry.id === itemId)
    if (!item) return false
    const reason = (await dialogs.prompt({
      title: `Alasan memulihkan ${item.name}`,
      message: 'Alasan pemulihan dicatat pada riwayat perubahan stok. Minimal 5 karakter.',
      inputLabel: 'Alasan pemulihan', minLength: 5,
      minLengthMessage: 'Barang belum dipulihkan. Alasan minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false
    const { data: restored, error } = await supabase.rpc('set_inventory_item_archive', {
      p_item_id: itemId, p_archive: false, p_reason: reason,
    })
    if (error || !restored) {
      announce(error ? formatActionError(error, 'Barang tidak dapat dipulihkan. Periksa apakah nama barang sudah digunakan di ruangan tersebut.') : 'Barang tidak ditemukan atau nama barang sudah digunakan di ruangan tersebut.')
      return false
    }
    setInventoryItems((previous) => previous.map((entry) => itemId === entry.id ? { ...entry, isActive: true } : entry))
    setInventoryStockHistory((previous) => [mapInventoryStockHistoryRow(restored as Record<string, unknown>), ...previous])
    announce('Barang dipulihkan dan alasannya dicatat pada riwayat perubahan stok.')
    return true
  }

  async function deleteArchivedInventoryItem(itemId: string, reason: string) {
    if (!supabase || !profile || profile.role !== 'admin' || reason.trim().length < 5) return false
    const { data: deleted, error } = await supabase.rpc('admin_delete_archived_inventory_item', {
      p_item_id: itemId, p_reason: reason.trim(),
    })
    if (error || !deleted) {
      announce(error ? formatActionError(error, 'Barang tidak dapat dihapus permanen. Riwayat peminjaman/pengadaan harus dipertahankan.') : 'Barang tidak ditemukan atau belum diarsipkan.')
      return false
    }
    const deletedItem = inventoryItems.find((item) => item.id === itemId)
    if (deletedItem) {
      // Mempertahankan nama barang pada riwayat yang sedang tampil sebelum data dimuat ulang.
      setItemLoans((previous) => previous.map((loan) => loan.itemId === itemId
        ? { ...loan, itemNameSnapshot: loan.itemNameSnapshot ?? deletedItem.name }
        : loan))
      setProcurementRequests((previous) => previous.map((request) => request.itemId === itemId
        ? { ...request, itemNameSnapshot: request.itemNameSnapshot ?? deletedItem.name }
        : request))
    }
    setInventoryItems((previous) => previous.filter((item) => item.id !== itemId))
    setInventoryStockHistory((previous) => [mapInventoryStockHistoryRow(deleted as Record<string, unknown>), ...previous])
    announce('Barang dihapus permanen dan alasan penghapusan dicatat pada riwayat perubahan stok.')
    return true
  }

  // Catat usulan pengadaan beserta kondisi stok saat pengajuan sebagai data pembanding.
  async function submitProcurement(item: InventoryItem, requestedQuantity: number, reason: string) {
    if (!supabase || !profile || profile.role !== 'sarpras' || !Number.isSafeInteger(requestedQuantity) || requestedQuantity < 1) return false
    const { data: saved, error } = await supabase.from('inventory_procurement_requests').insert({
      item_id: item.id, requested_by: profile.id, requested_quantity: requestedQuantity,
      stock_at_request: item.currentQuantity, minimum_stock_at_request: item.minimumStock, reason,
    }).select('*').single()
    if (error || !saved) { announce(formatActionError(error ?? {}, 'Rekomendasi pengadaan gagal dikirim.')); return false }
    setProcurementRequests((previous) => [{ id: saved.id, itemId: saved.item_id, requestedBy: saved.requested_by,
      requestedQuantity: saved.requested_quantity, stockAtRequest: saved.stock_at_request,
      minimumStockAtRequest: saved.minimum_stock_at_request, reason: saved.reason,
      status: saved.status, decisionNote: saved.decision_note, receivedQuantity: saved.received_quantity,
      revisionDeclinedAt: saved.revision_declined_at ?? null, createdAt: saved.created_at, updatedAt: saved.updated_at }, ...previous])
    announce('Rekomendasi pengadaan dikirim kepada Kepala Sekolah.')
    return true
  }

  // Kepala Sekolah memutuskan rekomendasi melalui RPC; penolakan harus disertai alasan.
  async function reviewProcurement(id: string, approve: boolean) {
    if (!supabase) return
    const note = approve ? null : (await dialogs.prompt({ title: 'Tolak rekomendasi pengadaan', message: 'Tuliskan alasan penolakan.', inputLabel: 'Alasan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Penolakan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' }))?.trim()
    if (!approve && (!note || note.length < 5)) return
    const { data: updated, error } = await supabase.rpc('review_inventory_procurement', { p_request_id: id, p_approve: approve, p_note: note ?? null })
    if (error || !updated) { announce(formatActionError(error ?? {}, 'Keputusan pengadaan gagal disimpan.')); return }
    setProcurementRequests((previous) => previous.map((request) => request.id === id ? { ...request, status: updated.status, decisionNote: updated.decision_note, updatedAt: updated.updated_at } : request))
    announce(approve ? 'Rekomendasi disetujui.' : 'Rekomendasi ditolak.')
  }

  // Catat jumlah barang yang benar-benar diterima, lalu muat ulang inventaris dan riwayat stok.
  async function completeProcurement(id: string, quantity: number) {
    if (!supabase) return
    const { data: updated, error } = await supabase.rpc('complete_inventory_procurement', { p_request_id: id, p_received_quantity: quantity })
    if (error || !updated) { announce(formatActionError(error ?? {}, 'Penerimaan barang gagal dicatat.')); return }
    setProcurementRequests((previous) => previous.map((request) => request.id === id ? { ...request, status: updated.status, receivedQuantity: updated.received_quantity } : request))
    const { data: rows } = await supabase.from('room_inventory_items').select('*').order('name')
    if (rows) setInventoryItems(rows.map((item) => ({ id: item.id, roomId: item.room_id, name: item.name, quantity: item.quantity,
      currentQuantity: currentInventoryQuantity(item.quantity, item.active_damaged_quantity, item.active_loaned_quantity ?? 0),
      activeDamagedQuantity: item.active_damaged_quantity, activeLoanedQuantity: item.active_loaned_quantity ?? 0,
      minimumStock: item.minimum_stock ?? 0, isActive: item.is_active })))
    const { data: historyRows, error: historyError } = await supabase.from('inventory_stock_history').select('*').order('occurred_at', { ascending: false })
    if (historyRows) {
      setInventoryStockHistory(historyRows.map((row) => ({
        id: row.id, itemId: row.item_id, itemName: row.item_name,
        // Mempertahankan nama ruangan ketika riwayat penerimaan dimuat ulang.
        roomName: row.room_name ?? null,
        quantityBefore: row.quantity_before, quantityAfter: row.quantity_after,
        minimumStockBefore: row.minimum_stock_before, minimumStockAfter: row.minimum_stock_after,
        reason: row.reason, action: row.action ?? 'stock_updated', actorId: row.actor_id, actorName: row.actor_name, actorRole: row.actor_role,
        occurredAt: row.occurred_at, isArchived: row.is_archived, archivedAt: row.archived_at,
        archivedBy: row.archived_by, archiveReason: row.archive_reason,
      })) as InventoryStockHistory[])
    }
    if (historyError) setInventoryStockHistoryError('Riwayat perubahan stok belum dapat diperbarui.')
    announce('Barang diterima dan stok diperbarui.')
  }

  return { addInventoryItem, saveInventoryStockSettings, saveRoomInventorySettings, archiveInventoryItem, restoreInventoryItem, deleteArchivedInventoryItem, submitProcurement, reviewProcurement, completeProcurement }
}
