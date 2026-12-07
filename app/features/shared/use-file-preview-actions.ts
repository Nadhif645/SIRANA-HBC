// Membuka surat, PDF rekomendasi, dan foto arsip melalui pratinjau aplikasi.
import type { Dispatch, SetStateAction } from 'react'
import { formatActionError } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import { supabase } from '@/lib/supabase'
import type { Booking } from '@/app/types/data-booking-ruangan'
import type { DamagePhoto } from '@/app/types/data-laporan-kerusakan'
import type { Role } from '@/app/types/data-akun-pengelola'

type OpenDocument = { name: string; url: string } | null
type OpenPhoto = { name: string; photos: DamagePhoto[]; index: number } | null

export function useFilePreviewActions({
  profile,
  setOpenDocument,
  setOpenPhoto,
  setPhotoZoom,
  rememberFocus,
  announce,
}: {
  profile: { role: Role } | null
  setOpenDocument: Dispatch<SetStateAction<OpenDocument>>
  setOpenPhoto: Dispatch<SetStateAction<OpenPhoto>>
  setPhotoZoom: Dispatch<SetStateAction<number>>
  rememberFocus: () => void
  announce: (message: string) => void
}) {
  // Unduh PDF dari bucket yang sesuai lalu buat URL sementara untuk dialog pratinjau.
  async function readStoredPdf(bucket: 'booking-letters' | 'sarpras-reports', path: string | null, name: string) {
    rememberFocus()
    if (!supabase || !path) {
      announce('File PDF tidak tersedia.')
      return
    }
    const { data: file, error } = await supabase.storage.from(bucket).download(path)
    if (error || !file) {
      announce(error ? formatActionError(error, 'File PDF gagal dibuka. Coba lagi atau hubungi pengirim file.') : 'File PDF tidak ditemukan.')
      return
    }
    setOpenDocument({ name, url: URL.createObjectURL(file) })
  }

  async function readBookingLetter(booking: Booking) {
    await readStoredPdf('booking-letters', booking.letterId, booking.letterName ?? 'Surat pengajuan.pdf')
  }

  async function readSarprasReport(path: string | null, name: string) {
    await readStoredPdf('sarpras-reports', path, name)
  }

  // Simpan fokus pemanggil dan buka kumpulan foto pada indeks yang diminta.
  function openTicketPhoto(name: string, photos: DamagePhoto[], index = 0) {
    if (photos.length === 0) return
    rememberFocus()
    setPhotoZoom(1)
    setOpenPhoto({ name, photos, index })
  }

  // Foto arsip hanya dapat dibuka Admin; URL bertanda tangan berlaku terbatas.
  async function readArchivedPhoto(path: string, label: string) {
    if (!supabase || profile?.role !== 'admin') return
    const { data: signed, error } = await supabase.storage.from('damage-photos').createSignedUrl(path, 3600)
    if (error || !signed?.signedUrl) {
      announce(formatActionError(error ?? {}, 'Foto arsip gagal dibuka.'))
      return
    }
    openTicketPhoto(label, [{ path, url: signed.signedUrl, name: label }])
  }

  return { readStoredPdf, readBookingLetter, readSarprasReport, openTicketPhoto, readArchivedPhoto }
}
