// Menyimpan label status pengajuan dan tingkat kerusakan yang dipakai antarmuka.
import type { BookingStatus } from '@/app/types/data-booking-ruangan'
import type { DamageSeverity, TicketStatus } from '@/app/types/tipe-data-inventaris-dan-alur'

export const DAMAGE_SEVERITY_LABELS: Record<DamageSeverity, string> = {
  ringan: 'Ringan',
  sedang: 'Sedang',
  berat: 'Berat',
}

export const DAMAGE_SEVERITY_DESCRIPTIONS: Record<DamageSeverity, string> = {
  ringan: 'Barang tetap berfungsi normal. Kerusakan kecil seperti coretan atau lecet tidak mengganggu penggunaan.',
  sedang: 'Barang masih dapat digunakan, tetapi kerusakan mengganggu. Contoh: kaki kursi tidak rata atau printer sesekali macet.',
  berat: 'Barang tidak dapat digunakan sama sekali dan perlu diperbaiki sebelum dipakai kembali.',
}

export const TICKET_LABELS: Record<TicketStatus, string> = {
  diajukan: 'Diajukan',
  verifikasi_sarpras: 'Verifikasi Sarpras',
  verifikasi_lapangan: 'Verifikasi Lapangan',
  menunggu_kepsek: 'Menunggu Kepala Sekolah',
  proses_perbaikan: 'Proses Perbaikan',
  selesai: 'Selesai',
  ditolak: 'Ditolak',
}

export const BOOKING_LABELS: Record<BookingStatus, string> = {
  diajukan_sarpras: 'Menunggu rekomendasi Sarpras',
  menunggu_kepsek: 'Menunggu persetujuan Kepala Sekolah',
  disetujui: 'Disetujui',
  ditolak: 'Ditolak',
  dibatalkan: 'Dibatalkan',
}

// Urutan ini dipakai komponen progres untuk menggambarkan perjalanan laporan hingga selesai.
export const TICKET_STEPS: TicketStatus[] = [
  'diajukan',
  'verifikasi_sarpras',
  'verifikasi_lapangan',
  'menunggu_kepsek',
  'proses_perbaikan',
  'selesai',
]
