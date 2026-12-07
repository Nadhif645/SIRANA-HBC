// Menyimpan revisi atau penolakan revisi pada pengajuan dan menyegarkan datanya.
import type { Dispatch, SetStateAction } from 'react'
import { formatActionError } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import { newId } from '@/app/features/shared/generator-id-unik'
import { supabase } from '@/lib/supabase'
import type { Role } from '@/app/types/data-akun-pengelola'
import type { PrototypeData } from '@/app/types/data-aplikasi'
import type { DamagePhoto } from '@/app/types/data-laporan-kerusakan'
import type { ItemLoan, LoanStatus } from '@/app/types/data-peminjaman-barang'
import type { ProcurementRequest } from '@/app/types/data-pengadaan-dan-riwayat-stok'
import type { RevisionFiles, RevisionTarget, RevisionValues } from '@/app/types/data-revisi-pengajuan'
import type { BookingStatus } from '@/app/types/data-booking-ruangan'
import type { DamageSeverity, TicketStatus } from '@/app/types/tipe-data-inventaris-dan-alur'

type RevisionProfile = { id: string; role: Role } | null
type AuthUser = { id: string; email: string } | null
type Confirm = (message: string) => Promise<boolean>

export function useSubmissionRevisionActions({
  authUser,
  profile,
  confirm,
  setData,
  setItemLoans,
  setProcurementRequests,
  announce,
}: {
  authUser: AuthUser
  profile: RevisionProfile
  confirm: Confirm
  setData: Dispatch<SetStateAction<PrototypeData>>
  setItemLoans: Dispatch<SetStateAction<ItemLoan[]>>
  setProcurementRequests: Dispatch<SetStateAction<ProcurementRequest[]>>
  announce: (message: string) => void
}) {
  // Unggah berkas revisi bila ada, jalankan RPC untuk menerapkan perubahan, lalu perbarui state lokal.
  async function handleSubmissionRevision(
    target: RevisionTarget,
    action: 'decline' | 'revise',
    values: RevisionValues = {},
    files: RevisionFiles = { bookingLetter: null, photos: [] },
  ) {
    if (!supabase || !authUser || !profile) return false
    if (action === 'decline' && !await confirm('Pilih Tidak revisi? Pilihan ini menutup kesempatan revisi untuk pengajuan ini.')) return false
    const uploadedPaths: string[] = []
    const payload: Record<string, unknown> = { ...values }

    if (action === 'revise' && target.kind === 'booking' && files.bookingLetter) {
      const file = files.bookingLetter
      if ((file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) || file.size > 8 * 1024 * 1024) {
        announce('Surat booking revisi harus berupa PDF maksimal 8 MB.')
        return false
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const path = `${authUser.id}/${target.record.id}__revisi-${newId()}-${safeName}`
      const result = await supabase.storage.from('booking-letters').upload(path, file, { contentType: 'application/pdf', upsert: false })
      if (result.error) { announce(formatActionError(result.error, 'Surat booking revisi gagal diunggah.')); return false }
      uploadedPaths.push(path)
      payload.letter_path = path
    }

    if (action === 'revise' && target.kind === 'ticket' && files.photos.length > 0) {
      const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
      if (files.photos.some((file) => !allowedTypes.has(file.type) || file.size > 3 * 1024 * 1024)) {
        announce('Foto revisi harus JPG, PNG, WebP, atau GIF dan maksimal 3 MB per foto.')
        return false
      }
      const nextPaths: string[] = []
      for (const [index, file] of files.photos.entries()) {
        const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
        const path = `${authUser.id}/${target.record.id}-revisi-${newId()}-${index + 1}.${extension}`
        const result = await supabase.storage.from('damage-photos').upload(path, file, { upsert: false })
        if (result.error) {
          if (uploadedPaths.length > 0) await supabase.storage.from('damage-photos').remove(uploadedPaths)
          announce(formatActionError(result.error, `Foto ${file.name} gagal diunggah.`))
          return false
        }
        uploadedPaths.push(path)
        nextPaths.push(path)
      }
      payload.photo_urls = nextPaths
    }

    // RPC menjadi titik penerapan revisi agar aturan kelayakan dan arsip versi lama ditangani database.
    const { data, error } = await supabase.rpc('update_submission_revision', {
      p_kind: target.kind, p_id: target.record.id, p_action: action, p_values: payload,
    })
    if (error || !data?.row) {
      if (uploadedPaths.length > 0) {
        const bucket = target.kind === 'ticket' ? 'damage-photos' : 'booking-letters'
        await supabase.storage.from(bucket).remove(uploadedPaths)
      }
      announce(error ? formatActionError(error, 'Perubahan revisi gagal disimpan. Muat ulang riwayat lalu coba lagi.') : 'Pengajuan tidak ditemukan atau sudah tidak dapat direvisi.')
      return false
    }

    const row = data.row as Record<string, any>
    if (target.kind === 'ticket') {
      const photoPaths: string[] = Array.isArray(row.photo_urls) && row.photo_urls.length > 0 ? row.photo_urls : row.photo_url ? [row.photo_url] : []
      const photos = (await Promise.all(photoPaths.map(async (path, index) => {
        const { data: signed } = await supabase!.storage.from('damage-photos').createSignedUrl(path, 3600)
        return signed?.signedUrl ? { path, url: signed.signedUrl, name: `Foto ${index + 1}` } : null
      }))).filter((entry): entry is DamagePhoto => entry !== null)
      setData((previous) => ({ ...previous, tickets: previous.tickets.map((ticket) => ticket.id === row.id ? {
        ...ticket, title: row.title, category: row.category, description: row.description,
        damagedQuantity: row.damaged_quantity, damageSeverity: row.damage_severity as DamageSeverity | null,
        photos, status: row.status as TicketStatus, rejectionNote: row.decision_note ?? null,
        rejectionStage: row.rejection_stage as TicketStatus | null, isArchived: row.is_archived ?? false,
        revisionDeclinedAt: row.revision_declined_at ?? null,
      } : ticket) }))
    } else if (target.kind === 'booking') {
      setData((previous) => ({ ...previous, bookings: previous.bookings.map((booking) => booking.id === row.id ? {
        ...booking, date: row.booking_date, start: String(row.start_time).slice(0, 5), end: String(row.end_time).slice(0, 5),
        requestedCapacity: row.requested_capacity, purpose: row.purpose, letterId: row.letter_path,
        letterName: files.bookingLetter?.name ?? booking.letterName, status: row.status as BookingStatus,
        rejectionNote: row.sarpras_note ?? row.decision_note ?? null,
        rejectionStage: row.rejection_stage as BookingStatus | null, revisionDeclinedAt: row.revision_declined_at ?? null,
      } : booking) }))
    } else if (target.kind === 'loan') {
      setItemLoans((previous) => previous.map((loan) => loan.id === row.id ? {
        ...loan, itemId: row.item_id, sourceRoomId: row.source_room_id, destinationRoomId: row.destination_room_id,
        quantity: row.quantity, reason: row.reason, expectedReturnDate: row.expected_return_date,
        status: row.status as LoanStatus, decisionNote: row.decision_note ?? null,
        revisionDeclinedAt: row.revision_declined_at ?? null,
      } : loan))
    } else {
      setProcurementRequests((previous) => previous.map((request) => request.id === row.id ? {
        ...request, itemId: row.item_id, requestedQuantity: row.requested_quantity,
        stockAtRequest: row.stock_at_request, minimumStockAtRequest: row.minimum_stock_at_request,
        reason: row.reason, status: row.status as ProcurementRequest['status'], decisionNote: row.decision_note ?? null,
        revisionDeclinedAt: row.revision_declined_at ?? null, updatedAt: row.updated_at,
      } : request))
    }

    announce(action === 'decline' ? 'Pilihan Tidak revisi berhasil disimpan. Revisi pengajuan ditutup.' : 'Revisi berhasil disimpan. Versi sebelumnya tersimpan di arsip Admin.')
    return true
  }

  return { handleSubmissionRevision }
}
