// Menyiapkan, memvalidasi, dan mengirim rekomendasi Sarpras.
import type { ChangeEvent, Dispatch, FormEvent, SetStateAction } from 'react'
import { createRecommendationPdf } from '@/app/features/shared/pdf-rekomendasi-sarpras'
import { formatActionError } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import { formatDate, todayLocal } from '@/app/features/shared/format-tanggal-dan-waktu'
import { newId } from '@/app/features/shared/generator-id-unik'
import { supabase } from '@/lib/supabase'
import type { Role } from '@/app/types/data-akun-pengelola'
import type { PrototypeData } from '@/app/types/data-aplikasi'
import type { Booking } from '@/app/types/data-booking-ruangan'
import type { DamageSeverity, InventoryItem } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { Ticket } from '@/app/types/data-laporan-kerusakan'
import type { ItemLoan, LoanStatus } from '@/app/types/data-peminjaman-barang'


export interface RecommendationDraft {
  kind: 'ticket' | 'booking' | 'loan'
  id: string
  title: string
  reference: string
  details: string[]
}

type RecommendationProfile = { id: string; role: Role } | null

export function useRecommendationActions({
  data,
  inventoryItems,

  profile,
  recommendationDraft,
  recommendationMode,
  recommendationText,
  recommendationPdf,
  damageSeverityLabels,
  setData,
  setItemLoans,
  setRecommendationDraft,
  setRecommendationMode,
  setRecommendationText,
  setRecommendationPdf,
  setRecommendationSubmitting,
  rememberFocus,
  announce,
}: {
  data: PrototypeData
  inventoryItems: InventoryItem[]

  profile: RecommendationProfile
  recommendationDraft: RecommendationDraft | null
  recommendationMode: 'text' | 'upload'
  recommendationText: string
  recommendationPdf: File | null
  damageSeverityLabels: Record<DamageSeverity, string>
  setData: Dispatch<SetStateAction<PrototypeData>>
  setItemLoans: Dispatch<SetStateAction<ItemLoan[]>>
  setRecommendationDraft: Dispatch<SetStateAction<RecommendationDraft | null>>
  setRecommendationMode: Dispatch<SetStateAction<'text' | 'upload'>>
  setRecommendationText: Dispatch<SetStateAction<string>>
  setRecommendationPdf: Dispatch<SetStateAction<File | null>>
  setRecommendationSubmitting: Dispatch<SetStateAction<boolean>>
  rememberFocus: () => void
  announce: (message: string) => void
}) {
  // Siapkan dialog rekomendasi baru dengan state bersih dan simpan fokus untuk pemulihan setelah dialog.
  function startRecommendation(draft: RecommendationDraft) {
    rememberFocus()
    setRecommendationMode('text')
    setRecommendationText('')
    setRecommendationPdf(null)
    setRecommendationDraft(draft)
  }

  function prepareTicketRecommendation(ticket: Ticket) {
    startRecommendation({
      kind: 'ticket', id: ticket.id, title: 'Laporan kerusakan', reference: ticket.number,
      details: [`Judul: ${ticket.title}`, `Fasilitas: ${ticket.equipment}`, `Jumlah rusak: ${ticket.damagedQuantity ?? '–'}`, `Nama ruangan: ${ticket.roomName ?? 'Tidak diketahui'}`, `Lokasi: ${ticket.location}`, `Jenis: ${ticket.category}`, ...(ticket.damageSeverity ? [`Tingkat kerusakan: ${damageSeverityLabels[ticket.damageSeverity]}`] : []), `Deskripsi: ${ticket.description}`],
    })
  }

  function prepareBookingRecommendation(booking: Booking) {
    const room = data.rooms.find((item) => item.id === booking.roomId)
    startRecommendation({
      kind: 'booking', id: booking.id, title: 'Booking ruangan', reference: booking.id,
      details: [`Pemohon: ${booking.requester}`, `Ruangan: ${room?.name ?? 'Ruangan'}`, `Tanggal: ${formatDate(booking.date)}`, `Waktu: ${booking.start} sampai ${booking.end}`, `Kapasitas: ${booking.requestedCapacity} orang`, `Keperluan: ${booking.purpose}`],
    })
  }

  function prepareLoanRecommendation(loan: ItemLoan) {
    const item = inventoryItems.find((row) => row.id === loan.itemId)
    const source = data.rooms.find((room) => room.id === loan.sourceRoomId)
    const destination = data.rooms.find((room) => room.id === loan.destinationRoomId)
    startRecommendation({
      kind: 'loan', id: loan.id, title: 'Rekomendasi peminjaman barang', reference: loan.id,
      details: [
        `Pemohon: ${loan.requesterName}`,
        `Barang: ${item?.name ?? 'Barang'}`,
        `Jumlah: ${loan.quantity} unit`,
        `Ruangan asal: ${source?.name ?? 'Ruangan'}`,
        `Ruangan tujuan: ${destination?.name ?? 'Ruangan'}`,
        `Rencana pengembalian: ${formatDate(loan.expectedReturnDate)}`,
        `Alasan peminjaman: ${loan.reason}`,
      ],
    })
  }

  // Validasi peran dan isi, simpan PDF privat, kemudian teruskan target ke tahap Kepala Sekolah.
  async function submitRecommendation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const draft = recommendationDraft
    const report = recommendationText.trim()
    const uploadedPdf = recommendationPdf
    if (!draft || !supabase || !profile || profile.role !== 'sarpras') return
    if (recommendationMode === 'text' && !report) {
      announce('Isi hasil pemeriksaan dan rekomendasi sebelum diteruskan.')
      return
    }
    if (recommendationMode === 'upload' && !uploadedPdf) {
      announce('Pilih PDF rekomendasi yang akan diteruskan.')
      return
    }

    setRecommendationSubmitting(true)
    const pdf = recommendationMode === 'text'
      ? createRecommendationPdf(draft.title, draft.reference, draft.details, report, formatDate(todayLocal()))
      : uploadedPdf!
    const path = `${profile.id}/${draft.kind}-${draft.id}-${newId()}-rekomendasi.pdf`
    const upload = await supabase.storage.from('sarpras-reports').upload(path, pdf, {
      contentType: 'application/pdf', upsert: false,
    })
    if (upload.error) {
      setRecommendationSubmitting(false)
      announce(formatActionError(upload.error, 'PDF rekomendasi gagal diunggah. Coba pilih file lagi.'))
      return
    }

    // Peminjaman memakai RPC khusus karena perubahan statusnya mengikuti alur peminjaman barang.
    if (draft.kind === 'loan') {
      const { data: updated, error } = await supabase.rpc('submit_room_item_loan_recommendation', {
        p_loan_id: draft.id,
        p_report: recommendationMode === 'text' ? report : null,
        p_report_path: path,
      })
      if (error || !updated) {
        await supabase.storage.from('sarpras-reports').remove([path])
        setRecommendationSubmitting(false)
        announce(error ? formatActionError(error, 'Rekomendasi peminjaman gagal diteruskan. Coba lagi.') : 'Pengajuan tidak ditemukan. Muat ulang daftar lalu coba lagi.')
        return
      }
      setItemLoans((previous) => previous.map((loan) => loan.id === draft.id ? {
        ...loan, status: updated.status as LoanStatus,
        sarprasReport: updated.sarpras_report ?? null,
        sarprasReportPath: updated.sarpras_report_path ?? path,
      } : loan))
      finishRecommendation()
      announce('PDF rekomendasi tersimpan dan pengajuan diteruskan kepada Kepala Sekolah.')
      return
    }

    const reportValue = recommendationMode === 'text' ? report : null
    const values = {
      status: 'menunggu_kepsek', sarpras_report: reportValue, sarpras_report_path: path,
      updated_at: new Date().toISOString(),
      ...(draft.kind === 'ticket' ? { verified_by: profile.id } : { recommended_by: profile.id }),
    }
    const table = draft.kind === 'ticket' ? 'damage_tickets' : 'room_bookings'
    const { data: updated, error } = await supabase.from(table).update(values).eq('id', draft.id).select('id').maybeSingle()
    if (error || !updated) {
      await supabase.storage.from('sarpras-reports').remove([path])
      setRecommendationSubmitting(false)
      announce(error ? formatActionError(error, 'Rekomendasi gagal diteruskan. Muat ulang daftar lalu coba lagi.') : 'Permintaan tidak ditemukan. Muat ulang daftar lalu coba lagi.')
      return
    }

    if (draft.kind === 'ticket') {
      setData((previous) => ({ ...previous, tickets: previous.tickets.map((ticket) => ticket.id === draft.id
        ? { ...ticket, status: 'menunggu_kepsek', sarprasReport: reportValue, sarprasReportPath: path }
        : ticket) }))
    } else {
      setData((previous) => ({ ...previous, bookings: previous.bookings.map((booking) => booking.id === draft.id
        ? { ...booking, status: 'menunggu_kepsek', sarprasReport: reportValue, sarprasReportPath: path }
        : booking) }))
    }
    finishRecommendation()
    announce('Rekomendasi dan PDF Sarpras tersimpan, permintaan diteruskan ke Kepala Sekolah.')
  }

  function finishRecommendation() {
    setRecommendationSubmitting(false)
    setRecommendationDraft(null)
    setRecommendationMode('text')
    setRecommendationText('')
    setRecommendationPdf(null)
  }

  // Terima PDF hanya bila ukuran, ekstensi/tipe, dan signature berkas sesuai.
  async function handleRecommendationPdf(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0] ?? null
    if (!file) {
      setRecommendationPdf(null)
      return
    }
    if (file.size > 3 * 1024 * 1024) {
      setRecommendationPdf(null)
      input.value = ''
      announce('Ukuran PDF rekomendasi maksimal 3 MB.')
      return
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setRecommendationPdf(null)
      input.value = ''
      announce('Pilih file PDF untuk laporan rekomendasi.')
      return
    }
    if (await file.slice(0, 5).text() !== '%PDF-') {
      setRecommendationPdf(null)
      input.value = ''
      announce('File yang dipilih bukan dokumen PDF yang valid.')
      return
    }
    setRecommendationPdf(file)
  }

  return { prepareTicketRecommendation, prepareBookingRecommendation, prepareLoanRecommendation, submitRecommendation, handleRecommendationPdf }
}
