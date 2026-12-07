// Memperbarui antrean pengadaan dan peminjaman secara berkala untuk peninjau.
import { useEffect, type Dispatch, type SetStateAction } from 'react'
import { supabase } from '@/lib/supabase'
import type { DamagePhoto } from '@/app/types/data-laporan-kerusakan'
import type { ItemLoan, LoanStatus } from '@/app/types/data-peminjaman-barang'
import type { ProcurementRequest } from '@/app/types/data-pengadaan-dan-riwayat-stok'
import type { ManagedAccount, Role } from '@/app/types/data-akun-pengelola'

type QueueProfile = { fullName: string; role: Role } | null

export function useWorkflowQueueRefresh({
  authUserId,
  profile,
  ready,
  setItemLoans,
  setProcurementRequests,
  setManagedAccounts,
}: {
  authUserId: string | undefined
  profile: QueueProfile
  ready: boolean
  setItemLoans: Dispatch<SetStateAction<ItemLoan[]>>
  setProcurementRequests: Dispatch<SetStateAction<ProcurementRequest[]>>
  setManagedAccounts: (accounts: ManagedAccount[]) => void
}) {
  // Antrean pengadaan diperbarui dengan polling 30 detik, bukan subscription Realtime.
  useEffect(() => {
    if (!supabase || !ready || !profile || !['sarpras', 'kepsek', 'admin'].includes(profile.role)) return
    let active = true
    const refreshProcurementNotices = async () => {
      const { data: rows, error } = await supabase!.from('inventory_procurement_requests').select('*').order('created_at', { ascending: false })
      if (!active || error || !rows) return
      setProcurementRequests(rows.map((request) => ({
        id: request.id, itemId: request.item_id, requestedBy: request.requested_by,
        requestedQuantity: request.requested_quantity, stockAtRequest: request.stock_at_request,
        minimumStockAtRequest: request.minimum_stock_at_request, reason: request.reason,
        status: request.status as ProcurementRequest['status'], decisionNote: request.decision_note,
        receivedQuantity: request.received_quantity, revisionDeclinedAt: request.revision_declined_at ?? null,
        createdAt: request.created_at, updatedAt: request.updated_at,
        isArchived: request.is_archived ?? false, archivedAt: request.archived_at ?? null, archiveReason: request.archive_reason ?? null,
      })))
    }
    void refreshProcurementNotices()
    const interval = window.setInterval(refreshProcurementNotices, 30000)
    return () => { active = false; window.clearInterval(interval) }
  }, [profile?.role, ready])

  // Daftar akun Admin diperbarui berkala agar pendaftaran baru segera memunculkan badge.
  useEffect(() => {
    if (!supabase || !ready || profile?.role !== 'admin') return
    let active = true
    const refreshAccounts = async () => {
      const { data: rows, error } = await supabase!.from('profiles')
        .select('id, full_name, email, role, requested_role, approval_status, is_active, created_at')
        .order('created_at', { ascending: false })
      if (!active || error || !rows) return
      setManagedAccounts(rows.map((account) => ({
        id: account.id, fullName: account.full_name, email: account.email,
        role: (account.approval_status !== 'approved' ? account.requested_role : account.role) as Role,
        requestedRole: account.requested_role as Role,
        approvalStatus: account.approval_status as ManagedAccount['approvalStatus'],
        isActive: account.is_active, createdAt: account.created_at,
      })))
    }
    void refreshAccounts()
    const interval = window.setInterval(refreshAccounts, 30000)
    return () => { active = false; window.clearInterval(interval) }
  }, [profile?.role, ready, setManagedAccounts])

  // Antrean peminjaman dan bukti pengembalian juga dimuat ulang setiap 30 detik.
  useEffect(() => {
    if (!supabase || !ready || !profile || !['sarpras', 'kepsek', 'admin'].includes(profile.role)) return
    let active = true
    const refreshLoanQueue = async () => {
      const { data: rows, error } = await supabase!.from('room_item_loans').select('*').order('created_at', { ascending: false })
      if (!active || error || !rows) return
      const refreshedLoans = await Promise.all(rows.map(async (loan) => {
        const returnPhotoPaths: string[] = Array.isArray(loan.return_photo_urls) ? loan.return_photo_urls : []
        const returnPhotos = (await Promise.all(returnPhotoPaths.map(async (path, index) => {
          const { data: signed } = await supabase!.storage.from('loan-return-photos').createSignedUrl(path, 3600)
          return signed?.signedUrl ? { path, url: signed.signedUrl, name: `Bukti pengembalian ${index + 1}` } : null
        }))).filter((photo): photo is DamagePhoto => photo !== null)
        return {
          id: loan.id, itemId: loan.item_id, sourceRoomId: loan.source_room_id, destinationRoomId: loan.destination_room_id,
          requestedBy: loan.requested_by, requesterName: loan.requested_by === authUserId ? profile.fullName : 'Guru',
          quantity: loan.quantity, reason: loan.reason, expectedReturnDate: loan.expected_return_date,
          status: loan.status as LoanStatus, decisionNote: loan.decision_note,
          sarprasReport: loan.sarpras_report ?? null, sarprasReportPath: loan.sarpras_report_path ?? null,
          revisionDeclinedAt: loan.revision_declined_at ?? null, createdAt: loan.created_at,
          returnedAt: loan.returned_at ?? null, returnSubmittedAt: loan.return_submitted_at ?? null,
          rejectionStage: loan.rejection_stage as LoanStatus | null,
          returnPhotoPaths, returnPhotos,
          isArchived: loan.is_archived ?? false, archivedAt: loan.archived_at ?? null, archiveReason: loan.archive_reason ?? null,
        }
      }))
      if (active) setItemLoans(refreshedLoans)
    }
    void refreshLoanQueue()
    const interval = window.setInterval(refreshLoanQueue, 30000)
    return () => { active = false; window.clearInterval(interval) }
  }, [authUserId, profile, ready])
}
