// Menangani blocker arsip ruangan, penghapusan permanen, dan audit penghapusan.
import type { Dispatch, SetStateAction } from 'react'
import { supabase } from '@/lib/supabase'
import { useAppDialogs } from '@/app/dialog-provider'
import { formatActionError } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import type { Role } from '@/app/types/data-akun-pengelola'
import type { PrototypeData } from '@/app/types/data-aplikasi'
import type { RoomDeletionAuditEntry } from '@/app/types/data-audit-penghapusan-ruangan'
import type { InventoryItem } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { ItemLoan } from '@/app/types/data-peminjaman-barang'
import type { ProcurementRequest } from '@/app/types/data-pengadaan-dan-riwayat-stok'

type ArchiveProfile = { id: string; role: Role } | null

export function useRoomArchiveActions({
  data,
  setData,
  profile,
  itemLoans,
  inventoryItems,
  setInventoryItems,
  procurementRequests,
  roomDeletionAudit,
  setRoomDeletionAudit,
  setRoomDeletionAuditError,
  setBookingRoom,
  announce,
}: {
  data: PrototypeData
  setData: Dispatch<SetStateAction<PrototypeData>>
  profile: ArchiveProfile
  itemLoans: ItemLoan[]
  inventoryItems: InventoryItem[]
  setInventoryItems: Dispatch<SetStateAction<InventoryItem[]>>
  procurementRequests: ProcurementRequest[]
  roomDeletionAudit: RoomDeletionAuditEntry[]
  setRoomDeletionAudit: Dispatch<SetStateAction<RoomDeletionAuditEntry[]>>
  setRoomDeletionAuditError: Dispatch<SetStateAction<string>>
  setBookingRoom: Dispatch<SetStateAction<string>>
  announce: (message: string) => void
}) {
  const dialogs = useAppDialogs()

  // Arsip ditahan selama masih ada jadwal atau alur kerja aktif yang bergantung pada ruangan/barangnya.
  function getRoomArchiveBlockers(roomId: string) {
    const blockers: string[] = []
    const room = data.rooms.find((item) => item.id === roomId)
    // Hanya laporan yang belum selesai/ditolak dan booking yang belum berakhir menjadi penghalang.
    const unresolvedTickets = data.tickets.filter((ticket) => ticket.roomId === roomId && !['selesai', 'ditolak'].includes(ticket.status)).length
    const unresolvedBookings = data.bookings.filter((booking) => booking.roomId === roomId && (
      ['diajukan_sarpras', 'menunggu_kepsek'].includes(booking.status)
      || (booking.status === 'disetujui' && new Date(`${booking.date}T${booking.end}:00`).getTime() > Date.now())
    )).length
    const unresolvedLoans = itemLoans.filter((loan) =>
      (loan.sourceRoomId === roomId || loan.destinationRoomId === roomId) && !['dikembalikan', 'ditolak'].includes(loan.status),
    ).length
    const roomItemIds = new Set(inventoryItems.filter((item) => item.roomId === roomId).map((item) => item.id))
    const unresolvedProcurements = procurementRequests.filter((request) => roomItemIds.has(request.itemId) && ['menunggu_kepsek', 'disetujui'].includes(request.status)).length
    if (room?.occupiedUntil && new Date(room.occupiedUntil).getTime() > Date.now()) blockers.push('jadwal pemakaian masih aktif')
    if (unresolvedTickets) blockers.push(`${unresolvedTickets} laporan kerusakan belum selesai`)
    if (unresolvedBookings) blockers.push(`${unresolvedBookings} booking menunggu keputusan atau belum selesai`)
    if (unresolvedLoans) blockers.push(`${unresolvedLoans} peminjaman belum selesai atau belum dikembalikan`)
    if (unresolvedProcurements) blockers.push(`${unresolvedProcurements} usulan pengadaan belum selesai`)
    return blockers
  }

  // Arsip menyembunyikan ruangan dari pilihan baru tanpa menghapus riwayatnya.
  async function setRoomArchived(roomId: string, isArchived: boolean) {
    if (!supabase) return
    const room = data.rooms.find((item) => item.id === roomId)
    if (!room) return
    if (isArchived) {
      const blockers = getRoomArchiveBlockers(roomId)
      if (blockers.length) {
        announce(`Ruangan ${room.name} belum dapat diarsipkan: ${blockers.join('; ')}.`)
        return
      }
    }
    const { error } = await supabase.from('rooms').update({ is_archived: isArchived, updated_at: new Date().toISOString() }).eq('id', roomId)
    if (error) {
      announce(formatActionError(error, 'Status arsip ruangan gagal diperbarui. Coba lagi.'))
      return
    }
    setData((previous) => ({ ...previous, rooms: previous.rooms.map((item) => item.id === roomId ? { ...item, isArchived } : item) }))
    if (isArchived) setBookingRoom((current) => current === roomId
      ? data.rooms.find((item) => item.id !== roomId && !item.isArchived)?.id ?? ''
      : current)
    announce(isArchived ? `Ruangan ${room.name} diarsipkan. Riwayat booking tetap tersimpan.` : `Ruangan ${room.name} dipulihkan dari arsip.`)
  }

  // Penghapusan permanen dibatasi ke Admin, ruangan terarsip, alasan, dan konfirmasi eksplisit.
  async function deleteRoom(roomId: string) {
    if (!supabase || profile?.role !== 'admin') return
    const room = data.rooms.find((item) => item.id === roomId)
    if (!room || !room.isArchived) return
    const reason = (await dialogs.prompt({
      title: 'Alasan penghapusan ruangan',
      message: `Penghapusan ${room.name} (${room.code}) bersifat permanen dan akan dicatat di log audit.`,
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Penghapusan belum dapat dilanjutkan. Alasan harus minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return
    const confirmation = await dialogs.prompt({
      title: 'Konfirmasi penghapusan permanen',
      message: `Ketik DELETE persis untuk menghapus ruangan ${room.name} beserta data yang terhubung.`,
      inputLabel: 'Ketik DELETE', minLength: 6,
      minLengthMessage: 'Ketik DELETE persis untuk mengonfirmasi.',
    })
    if (confirmation !== 'DELETE') {
      announce('Penghapusan dibatalkan. Konfirmasi harus persis DELETE.')
      return
    }

    // RPC database menghapus ruangan dan mencatat snapshot audit secara atomik.
    const { data: auditId, error } = await supabase.rpc('admin_delete_archived_room', {
      p_room_id: roomId, p_reason: reason, p_confirmation: confirmation,
    })
    if (error || auditId === null) {
      announce(error ? formatActionError(error, 'Ruangan gagal dihapus permanen. Pastikan tidak ada laporan, booking, peminjaman, atau pengadaan yang masih aktif.') : 'Supabase tidak mengonfirmasi penghapusan ruangan.')
      return
    }

    // Simpan nama ruangan pada riwayat lokal sebelum menghapus referensi ruangan dari daftar.
    setData((previous) => ({
      ...previous,
      rooms: previous.rooms.filter((item) => item.id !== roomId),
      bookings: previous.bookings.map((booking) => booking.roomId === roomId ? { ...booking, roomNameSnapshot: room.name } : booking),
      tickets: previous.tickets.map((ticket) => ticket.roomId === roomId ? { ...ticket, roomId: null, roomName: room.name } : ticket),
    }))
    setInventoryItems((previous) => previous.filter((item) => item.roomId !== roomId))
    setBookingRoom((current) => current === roomId ? '' : current)
    const { data: auditRows, error: auditError } = await supabase.from('room_deletion_audit').select('*').eq('is_hidden', false).order('occurred_at', { ascending: false })
    if (auditRows) setRoomDeletionAudit(auditRows.map((row) => ({
      id: row.id, roomId: row.room_id, roomName: row.room_name, roomCode: row.room_code,
      reason: row.reason, actorId: row.actor_id, actorName: row.actor_name,
      actorRole: row.actor_role, beforeData: row.before_data, occurredAt: row.occurred_at,
      isArchived: row.is_archived, archivedAt: row.archived_at, archivedBy: row.archived_by, archiveReason: row.archive_reason,
    })) as RoomDeletionAuditEntry[])
    if (auditError) setRoomDeletionAuditError('Ruangan telah dihapus, tetapi log audit gagal dimuat ulang. Muat ulang halaman untuk memeriksanya.')
    announce(`Ruangan ${room.name} berhasil dihapus permanen dan dicatat di log audit (ID ${auditId}).`)
  }

  // Mengarsipkan entri hanya mengubah visibilitas daftar; snapshot audit tetap disimpan di Supabase.
  async function archiveRoomDeletionAuditEntry(auditId: number, archive: boolean) {
    if (!supabase || !profile || !['sarpras', 'admin'].includes(profile.role)) return
    const reason = (await dialogs.prompt({
      title: archive ? 'Arsipkan entri daftar' : 'Pulihkan entri daftar',
      message: archive ? 'Entri tetap tersimpan di Supabase dan dapat dilihat pada daftar arsip. Tuliskan alasan pengarsipan.' : 'Entri akan kembali ke daftar aktif. Tuliskan alasan pemulihan.',
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Alasan minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return
    const { data: updated, error } = await supabase.rpc('archive_room_deletion_audit_entry', {
      p_audit_id: auditId, p_archive: archive, p_reason: reason,
    })
    if (error || !updated) {
      announce(error ? formatActionError(error, 'Status arsip daftar gagal diperbarui.') : 'Supabase tidak mengonfirmasi perubahan arsip.')
      return
    }
    setRoomDeletionAudit((previous) => previous.map((entry) => entry.id === auditId ? {
      ...entry, isArchived: archive,
      archivedAt: archive && typeof updated.archived_at === 'string' ? updated.archived_at : null,
      archivedBy: archive && typeof updated.archived_by === 'string' ? updated.archived_by : null,
      archiveReason: archive ? reason : null,
    } : entry))
    announce(archive ? 'Entri diarsipkan dan tetap tersimpan di Supabase.' : 'Entri dipulihkan ke daftar aktif.')
  }

  // Mengarsipkan beberapa entri audit ruangan dengan satu alasan dan event per entri.
  async function archiveRoomDeletionAuditEntriesBatch(auditIds: number[]) {
    if (!supabase || !profile || !['sarpras', 'admin'].includes(profile.role) || auditIds.length === 0) return false
    const reason = (await dialogs.prompt({
      title: `Arsipkan ${auditIds.length} entri penghapusan ruangan`,
      message: 'Entri tetap tersimpan di Supabase. Tuliskan satu alasan untuk semua entri terpilih.',
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Alasan pengarsipan minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false
    const { data: savedRows, error } = await supabase.rpc('archive_room_deletion_audit_entries_batch', {
      p_audit_ids: auditIds, p_reason: reason,
    })
    if (error || !savedRows) {
      announce(error ? formatActionError(error, 'Entri audit ruangan gagal diarsipkan.') : 'Supabase tidak mengonfirmasi pengarsipan batch.')
      return false
    }
    setRoomDeletionAudit((previous) => previous.map((entry) => auditIds.includes(entry.id) ? {
      ...entry, isArchived: true, archivedAt: new Date().toISOString(), archivedBy: profile.id, archiveReason: reason,
    } : entry))
    announce(`${savedRows.length} entri audit ruangan berhasil diarsipkan.`)
    return true
  }

  // Admin hanya dapat menyembunyikan entri yang sudah diarsipkan; record audit tidak dihapus.
  async function hideRoomDeletionAuditEntry(auditId: number) {
    if (!supabase || profile?.role !== 'admin') return
    const entry = roomDeletionAudit.find((record) => record.id === auditId)
    if (!entry || !entry.isArchived) {
      announce('Arsipkan entri terlebih dahulu sebelum menghapusnya dari daftar.')
      return
    }
    const reason = (await dialogs.prompt({
      title: 'Hapus entri dari daftar arsip',
      message: 'Entri arsip akan hilang dari aplikasi, tetapi snapshot dan catatan audit tetap tersimpan di Supabase. Tuliskan alasan minimal 5 karakter.',
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Alasan minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return
    const confirmation = await dialogs.prompt({
      title: 'Konfirmasi penghapusan dari daftar arsip',
      message: 'Ketik DELETE persis untuk menghapus entri arsip dari aplikasi. Data audit tetap tersimpan di Supabase.',
      inputLabel: 'Ketik DELETE', minLength: 6,
      minLengthMessage: 'Ketik DELETE persis untuk mengonfirmasi.',
    })
    if (confirmation !== 'DELETE') {
      announce('Penghapusan dari daftar dibatalkan. Konfirmasi harus persis DELETE.')
      return
    }
    const { data: hiddenId, error } = await supabase.rpc('admin_hide_room_deletion_audit_entry', {
      p_audit_id: auditId, p_reason: reason, p_confirmation: confirmation,
    })
    if (error || hiddenId === null) {
      announce(error ? formatActionError(error, 'Entri gagal dihapus dari daftar.') : 'Supabase tidak mengonfirmasi tindakan.')
      return
    }
    setRoomDeletionAudit((previous) => previous.filter((entry) => entry.id !== auditId))
    announce('Entri arsip dihapus dari daftar aplikasi. Data dan catatan audit tetap tersimpan di Supabase.')
  }

  return { getRoomArchiveBlockers, setRoomArchived, deleteRoom, archiveRoomDeletionAuditEntry, archiveRoomDeletionAuditEntriesBatch, hideRoomDeletionAuditEntry }
}
