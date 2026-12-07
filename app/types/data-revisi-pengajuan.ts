// Menyatukan tipe target, nilai formulir, dan lampiran untuk revisi pengajuan.
import type { Booking } from '@/app/types/data-booking-ruangan'
import type { Ticket } from '@/app/types/data-laporan-kerusakan'
import type { ItemLoan } from '@/app/types/data-peminjaman-barang'
import type { ProcurementRequest } from '@/app/types/data-pengadaan-dan-riwayat-stok'

// Membatasi editor revisi pada salah satu dari empat jenis pengajuan yang didukung.
export type RevisionTarget =
  | { kind: 'ticket'; record: Ticket }
  | { kind: 'booking'; record: Booking }
  | { kind: 'loan'; record: ItemLoan }
  | { kind: 'procurement'; record: ProcurementRequest }

export type RevisionValues = Record<string, string>

// Lampiran opsional yang dapat diganti saat revisi booking atau laporan kerusakan.
export interface RevisionFiles {
  bookingLetter: File | null
  photos: File[]
}
