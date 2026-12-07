// Mengirim pengajuan peminjaman dan memperbarui proses pinjam-kembali barang.
import type { Dispatch, SetStateAction } from 'react'
import { useAppDialogs } from '@/app/dialog-provider'
import { loanStatusLabel } from '@/app/features/guru/utilitas-peminjaman-barang'
import { currentInventoryQuantity } from '@/app/features/sarpras/perhitungan-stok-inventaris'
import { formatActionError } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import { newId } from '@/app/features/shared/generator-id-unik'
import { supabase } from '@/lib/supabase'
import type { Role } from '@/app/types/data-akun-pengelola'
import type { DamagePhoto } from '@/app/types/data-laporan-kerusakan'
import type { ItemLoan, LoanStatus } from '@/app/types/data-peminjaman-barang'
import type { InventoryItem } from '@/app/types/tipe-data-inventaris-dan-alur'

type LoanProfile = { id: string; fullName: string; role: Role } | null
type AuthUser = { id: string; email: string } | null
type NewLoanValues = {
  itemId: string
  sourceRoomId: string
  destinationRoomId: string
  quantity: number
  reason: string
  expectedReturnDate: string
}

export function useItemLoanActions({
  profile,
  authUser,
  itemLoans,
  setItemLoans,
  setInventoryItems,
  announce,
}: {
  profile: LoanProfile
  authUser: AuthUser
  itemLoans: ItemLoan[]
  setItemLoans: Dispatch<SetStateAction<ItemLoan[]>>
  setInventoryItems: Dispatch<SetStateAction<InventoryItem[]>>
  announce: (message: string) => void
}) {
  const dialogs = useAppDialogs()

  // RPC memvalidasi role, referensi ruangan, dan stok sebelum permintaan disimpan.
  async function createLoan(values: NewLoanValues) {
    if (!supabase || !profile) return false
    const { data: saved, error } = await supabase.rpc('submit_room_item_loan', {
      p_item_id: values.itemId,
      p_source_room_id: values.sourceRoomId,
      p_destination_room_id: values.destinationRoomId,
      p_quantity: values.quantity,
      p_reason: values.reason,
      p_expected_return_date: values.expectedReturnDate,
    })
    if (error || !saved) { announce(formatActionError(error ?? {}, 'Pengajuan peminjaman gagal dikirim.')); return false }
    setItemLoans((previous) => [{ id: saved.id, itemId: saved.item_id, sourceRoomId: saved.source_room_id,
      destinationRoomId: saved.destination_room_id, requestedBy: saved.requested_by, requesterName: profile.fullName,
      quantity: saved.quantity, reason: saved.reason, expectedReturnDate: saved.expected_return_date,
      status: saved.status, decisionNote: saved.decision_note,
      sarprasReport: saved.sarpras_report ?? null, sarprasReportPath: saved.sarpras_report_path ?? null,
      revisionDeclinedAt: saved.revision_declined_at ?? null, createdAt: saved.created_at,
      returnedAt: saved.returned_at ?? null, returnSubmittedAt: saved.return_submitted_at ?? null }, ...previous])
    announce('Pengajuan peminjaman dikirim ke Wakasek Sarpras.')
    return true
  }

  // Perubahan tahap memakai RPC; bukti pengembalian diunggah lebih dulu agar path dapat diaudit.
  async function transitionLoan(id: string, status: LoanStatus, returnPhotos: File[] = []): Promise<boolean> {
    if (!supabase) return false
    const client = supabase
    const note = status === 'ditolak' ? (await dialogs.prompt({ title: 'Tolak peminjaman', message: 'Tuliskan alasan penolakan.', inputLabel: 'Alasan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Penolakan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' }))?.trim() : null
    if (status === 'ditolak' && (!note || note.length < 5)) return false
    const loan = itemLoans.find((entry) => entry.id === id)
    const uploadedPaths: string[] = []
    if (status === 'menunggu_verifikasi_kembali') {
      if (!loan || returnPhotos.length === 0) { announce('Lampirkan minimal satu foto bukti sebelum mengajukan pengembalian.'); return false }
      for (const [index, file] of returnPhotos.entries()) {
        if (!file.type.startsWith('image/') || file.size > 3 * 1024 * 1024) {
          if (uploadedPaths.length > 0) await client.storage.from('loan-return-photos').remove(uploadedPaths)
          announce('Setiap bukti harus berupa foto dengan ukuran maksimal 3 MB.'); return false
        }
        const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
        const path = `${authUser?.id}/${id}/${newId()}-${index + 1}.${extension}`
        const upload = await client.storage.from('loan-return-photos').upload(path, file, { contentType: file.type, upsert: false })
        if (upload.error) {
          if (uploadedPaths.length > 0) await client.storage.from('loan-return-photos').remove(uploadedPaths)
          announce(formatActionError(upload.error, `Foto ${file.name} gagal diunggah.`)); return false
        }
        uploadedPaths.push(path)
      }
    }
    // Jika transisi database gagal, hapus unggahan sementara agar tidak meninggalkan file yatim.
    const { data: updated, error } = await client.rpc('transition_room_item_loan', {
      p_loan_id: id, p_next_status: status, p_note: note ?? null, p_return_photo_urls: uploadedPaths,
    })
    if (error || !updated) {
      if (uploadedPaths.length > 0) await client.storage.from('loan-return-photos').remove(uploadedPaths)
      announce(formatActionError(error ?? {}, 'Tahap peminjaman gagal diperbarui.')); return false
    }
    // URL bertanda tangan hanya untuk menampilkan bukti; path tetap disimpan sebagai identitas file.
    const signedPhotos = await Promise.all(uploadedPaths.map(async (path, index) => {
      const { data: signed } = await client.storage.from('loan-return-photos').createSignedUrl(path, 3600)
      return signed?.signedUrl ? { path, url: signed.signedUrl, name: `Bukti pengembalian ${index + 1}` } : null
    }))
    setItemLoans((previous) => previous.map((entry) => entry.id === id ? {
      ...entry, status: updated.status, decisionNote: updated.decision_note,
      returnedAt: updated.returned_at ?? entry.returnedAt,
      returnSubmittedAt: updated.return_submitted_at ?? entry.returnSubmittedAt,
      rejectionStage: updated.rejection_stage as LoanStatus | null ?? entry.rejectionStage,
      returnPhotoPaths: uploadedPaths.length ? uploadedPaths : entry.returnPhotoPaths,
      returnPhotos: signedPhotos.filter((photo): photo is DamagePhoto => photo !== null).length ? signedPhotos.filter((photo): photo is DamagePhoto => photo !== null) : entry.returnPhotos,
      sarprasReport: updated.sarpras_report ?? entry.sarprasReport,
      sarprasReportPath: updated.sarpras_report_path ?? entry.sarprasReportPath,
    } : entry))
    // Status pinjam/kembali mengubah stok aktif, jadi muat ulang nilai inventaris dari database.
    const { data: rows } = await supabase.from('room_inventory_items').select('*').eq('is_active', true).order('name')
    if (rows) setInventoryItems(rows.map((item) => ({ id: item.id, roomId: item.room_id, name: item.name, quantity: item.quantity,
      currentQuantity: currentInventoryQuantity(item.quantity, item.active_damaged_quantity, item.active_loaned_quantity ?? 0),
      activeDamagedQuantity: item.active_damaged_quantity, activeLoanedQuantity: item.active_loaned_quantity ?? 0,
      minimumStock: item.minimum_stock ?? 0, isActive: item.is_active })))
    announce(`Tahap peminjaman diperbarui: ${loanStatusLabel(status)}.`)
    return true
  }

  return { createLoan, transitionLoan }
}
