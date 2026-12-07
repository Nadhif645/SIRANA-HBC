// Mengelola pengarsipan, pemulihan, dan penghapusan riwayat operasional.
import type { Dispatch, SetStateAction } from 'react'
import { supabase } from '@/lib/supabase'
import { useAppDialogs } from '@/app/dialog-provider'
import { formatActionError } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import type { Role } from '@/app/types/data-akun-pengelola'
import type { PrototypeData } from '@/app/types/data-aplikasi'
import type { TicketAuditEntry } from '@/app/types/data-laporan-kerusakan'
import type { ItemLoan } from '@/app/types/data-peminjaman-barang'
import type { InventoryStockHistory, ProcurementRequest } from '@/app/types/data-pengadaan-dan-riwayat-stok'
import type { ManagedHistoryKind, SubmissionRevisionArchive } from '@/app/types/data-riwayat-terkelola'

type ArchiveProfile = { id: string; role: Role } | null

export function useArchiveHistoryActions({
  profile,
  data,
  setData,
  setTicketAudit,
  setItemLoans,
  setProcurementRequests,
  setRevisionArchives,
  setInventoryStockHistory,
  announce,
}: {
  profile: ArchiveProfile
  data: PrototypeData
  setData: Dispatch<SetStateAction<PrototypeData>>
  setTicketAudit: Dispatch<SetStateAction<TicketAuditEntry[]>>
  setItemLoans: Dispatch<SetStateAction<ItemLoan[]>>
  setProcurementRequests: Dispatch<SetStateAction<ProcurementRequest[]>>
  setRevisionArchives: Dispatch<SetStateAction<SubmissionRevisionArchive[]>>
  setInventoryStockHistory: Dispatch<SetStateAction<InventoryStockHistory[]>>
  announce: (message: string) => void
}) {
  const dialogs = useAppDialogs()

  // Arsip laporan melalui RPC agar alasan dan jejak audit dicatat bersama perubahan status.
  async function setTicketArchived(ticketId: string, archive: boolean) {
    if (!supabase || !profile || !['admin', 'sarpras'].includes(profile.role)) return
    const reason = (await dialogs.prompt({
      title: archive ? 'Arsipkan laporan' : 'Pulihkan laporan dari arsip',
      message: archive ? 'Tuliskan alasan pengarsipan laporan.' : 'Tuliskan alasan pemulihan laporan dari arsip.',
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Tindakan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return
    const { data: updated, error } = await supabase.rpc('archive_damage_ticket', {
      p_ticket_id: ticketId, p_archive: archive, p_reason: reason ?? null,
    })
    if (error || !updated) { announce(error ? formatActionError(error, 'Status arsip gagal diperbarui.') : 'Laporan tidak ditemukan.'); return }
    setData((previous) => ({ ...previous, tickets: previous.tickets.map((ticket) => ticket.id === ticketId ? { ...ticket, isArchived: archive } : ticket) }))
    const { data: audit } = await supabase.from('damage_ticket_audit').select('id,ticket_id,ticket_number,action,actor_role,reason,occurred_at').eq('ticket_id', ticketId).order('occurred_at', { ascending: false })
    if (audit) setTicketAudit((previous) => [...(audit as TicketAuditEntry[]), ...previous.filter((entry) => entry.ticket_id !== ticketId)])
    announce(archive ? 'Laporan diarsipkan. Riwayat dan bukti tetap tersimpan.' : 'Laporan dipulihkan dari arsip.')
  }


  // Arsip/pemulihan booking, pinjaman, atau pengadaan menggunakan fungsi database yang sama.
  async function archiveWorkflowHistory(kind: Exclude<ManagedHistoryKind, 'revision_archive'>, recordId: string, archive: boolean) {
    if (!supabase || !profile || !['sarpras', 'admin'].includes(profile.role)) return
    const reason = (await dialogs.prompt({
      title: archive ? 'Arsipkan riwayat' : 'Pulihkan riwayat',
      message: archive ? 'Tuliskan alasan pengarsipan.' : 'Tuliskan alasan pemulihan dari arsip.',
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Alasan harus berisi minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return
    const { data: updated, error } = await supabase.rpc('archive_workflow_history', {
      p_entity_kind: kind, p_record_id: recordId, p_archive: archive, p_reason: reason,
    })
    if (error || !updated) {
      announce(error ? formatActionError(error, 'Status arsip gagal diperbarui.') : 'Riwayat tidak ditemukan.')
      return
    }
    const metadata = { isArchived: archive, archivedAt: archive ? new Date().toISOString() : null, archiveReason: archive ? reason : null }
    if (kind === 'booking') setData((previous) => ({ ...previous, bookings: previous.bookings.map((row) => row.id === recordId ? { ...row, ...metadata } : row) }))
    if (kind === 'loan') setItemLoans((previous) => previous.map((row) => row.id === recordId ? { ...row, ...metadata } : row))
    if (kind === 'procurement') setProcurementRequests((previous) => previous.map((row) => row.id === recordId ? { ...row, ...metadata } : row))
    announce(archive ? 'Riwayat diarsipkan.' : 'Riwayat dipulihkan dari arsip.')
  }

  // Penghapusan permanen dibatasi untuk Admin, meminta alasan dan konfirmasi literal DELETE, lalu membersihkan file.
  async function deleteArchivedHistory(kind: ManagedHistoryKind, recordIds: string[]) {
    if (!supabase || profile?.role !== 'admin' || recordIds.length === 0) return false
    const reason = (await dialogs.prompt({
      title: 'Hapus riwayat permanen',
      message: 'Penghapusan permanen akan dicatat di log audit. Tuliskan alasan yang dapat ditinjau kembali.',
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Penghapusan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false
    const confirmation = await dialogs.prompt({
      title: 'Konfirmasi penghapusan permanen',
      message: `Data terpilih: ${recordIds.length}. Ketik DELETE persis untuk melanjutkan.`,
      inputLabel: 'Ketik DELETE', minLength: 6,
      minLengthMessage: 'Ketik DELETE persis untuk mengonfirmasi.',
    })
    if (confirmation !== 'DELETE') {
      announce('Penghapusan dibatalkan. Konfirmasi harus persis DELETE.')
      return false
    }
    const { data: deletedRows, error } = await supabase.rpc('admin_delete_archived_history', {
      p_entity_kind: kind, p_record_ids: recordIds, p_reason: reason, p_confirmation: confirmation,
    })
    if (error || !deletedRows) {
      announce(error ? formatActionError(error, 'Riwayat gagal dihapus.') : 'Supabase tidak mengonfirmasi penghapusan.')
      return false
    }
    if (kind === 'booking') setData((previous) => ({ ...previous, bookings: previous.bookings.filter((row) => !recordIds.includes(row.id)) }))
    if (kind === 'loan') setItemLoans((previous) => previous.filter((row) => !recordIds.includes(row.id)))
    if (kind === 'procurement') setProcurementRequests((previous) => previous.filter((row) => !recordIds.includes(row.id)))
    if (kind === 'revision_archive') setRevisionArchives((previous) => previous.filter((row) => !recordIds.includes(String(row.id))))

    const cleanupErrors: string[] = []
    for (const row of deletedRows as { cleanup_files?: ({ bucket: string; path: string } | null)[] | null }[]) {
      const files = (row.cleanup_files ?? []).filter((file): file is { bucket: string; path: string } =>
        file !== null && typeof file.bucket === 'string' && typeof file.path === 'string' && file.bucket.length > 0 && file.path.length > 0,
      )
      for (const bucket of [...new Set(files.map((file) => file.bucket))]) {
        const paths = files.filter((file) => file.bucket === bucket).map((file) => file.path)
        if (!paths.length) continue
        try {
          const { error: cleanupError } = await supabase.storage.from(bucket).remove(paths)
          if (cleanupError) cleanupErrors.push(`${bucket}: ${cleanupError.message}`)
        } catch (cleanupError) {
          cleanupErrors.push(`${bucket}: ${cleanupError instanceof Error ? cleanupError.message : 'Gagal menghapus file Storage.'}`)
        }
      }
    }
    if (kind === 'revision_archive') {
      const { data: rows, error: loadError } = await supabase.from('submission_revision_archives').select('*').order('archived_at', { ascending: false })
      if (!loadError && rows) setRevisionArchives(rows as SubmissionRevisionArchive[])
    }
    announce(cleanupErrors.length
      ? `${deletedRows.length} data dihapus dan dicatat. Sebagian file Storage gagal dibersihkan: ${cleanupErrors.join('; ')}`
      : `${deletedRows.length} data dihapus permanen dan dicatat di log audit.`)
    return true
  }

  // Mengarsipkan atau memulihkan satu catatan perubahan stok dengan alasan.
  async function archiveInventoryStockHistory(historyId: number, archive: boolean) {
    if (!supabase || !profile || !['sarpras', 'admin'].includes(profile.role)) return false
    const reason = (await dialogs.prompt({
      title: archive ? 'Arsipkan riwayat perubahan stok' : 'Pulihkan riwayat perubahan stok',
      message: archive ? 'Tuliskan alasan pengarsipan.' : 'Tuliskan alasan pemulihan dari arsip.',
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Alasan harus berisi minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false
    const { data: saved, error } = await supabase.rpc('archive_inventory_stock_history', {
      p_history_id: historyId, p_archive: archive, p_reason: reason,
    })
    if (error || !saved) {
      announce(error ? formatActionError(error, 'Status arsip riwayat stok gagal diperbarui.') : 'Riwayat stok tidak ditemukan.')
      return false
    }
    setInventoryStockHistory((previous) => previous.map((entry) => entry.id === historyId ? {
      ...entry, isArchived: archive, archivedAt: archive ? String(saved.archived_at) : null,
      archivedBy: archive && typeof saved.archived_by === 'string' ? saved.archived_by : null,
      archiveReason: archive ? reason : null,
    } : entry))
    announce(archive ? 'Riwayat perubahan stok diarsipkan.' : 'Riwayat perubahan stok dipulihkan.')
    return true
  }

  // Menghapus riwayat stok hanya untuk Admin setelah alasan dan konfirmasi DELETE.
  async function deleteInventoryStockHistory(historyId: number) {
    if (!supabase || profile?.role !== 'admin') return false
    const reason = (await dialogs.prompt({
      title: 'Hapus riwayat stok permanen',
      message: 'Penghapusan akan dicatat di log audit. Tuliskan alasan minimal 5 karakter.',
      inputLabel: 'Alasan penghapusan', minLength: 5,
      minLengthMessage: 'Alasan penghapusan minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false
    const confirmation = await dialogs.prompt({
      title: 'Konfirmasi penghapusan permanen',
      message: 'Ketik DELETE persis untuk menghapus riwayat ini.',
      inputLabel: 'Ketik DELETE', minLength: 6,
      minLengthMessage: 'Ketik DELETE persis untuk mengonfirmasi.',
    })
    if (confirmation !== 'DELETE') {
      announce('Penghapusan dibatalkan. Konfirmasi harus persis DELETE.')
      return false
    }
    const { data: deletedId, error } = await supabase.rpc('admin_delete_inventory_stock_history', {
      p_history_id: historyId, p_reason: reason, p_confirmation: confirmation,
    })
    if (error || deletedId === null) {
      announce(error ? formatActionError(error, 'Riwayat stok gagal dihapus.') : 'Supabase tidak mengonfirmasi penghapusan.')
      return false
    }
    setInventoryStockHistory((previous) => previous.filter((entry) => entry.id !== historyId))
    announce('Riwayat perubahan stok dihapus permanen dan dicatat di log audit.')
    return true
  }

  return { setTicketArchived, archiveWorkflowHistory, deleteArchivedHistory, archiveInventoryStockHistory, deleteInventoryStockHistory }
}
