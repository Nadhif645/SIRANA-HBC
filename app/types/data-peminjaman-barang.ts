// Mendefinisikan status, data pengajuan peminjaman, dan bukti pengembalian barang.
import type { DamagePhoto } from '@/app/types/data-laporan-kerusakan'

export type LoanStatus = 'diajukan' | 'verifikasi_sarpras' | 'menunggu_kepsek' | 'disetujui' | 'ditolak' | 'dipinjam' | 'menunggu_verifikasi_kembali' | 'dikembalikan'

// Pengajuan peminjaman barang hingga persetujuan dan verifikasi bukti pengembalian.
export interface ItemLoan {
  id: string
  itemId: string
  // Menjaga nama barang pada riwayat walau data inventarisnya dihapus permanen.
  itemNameSnapshot?: string | null
  sourceRoomId: string
  destinationRoomId: string
  requestedBy: string
  requesterName: string
  quantity: number
  reason: string
  expectedReturnDate: string
  status: LoanStatus
  decisionNote: string | null
  sarprasReport: string | null
  sarprasReportPath: string | null
  revisionDeclinedAt: string | null
  createdAt: string
  returnedAt: string | null
  returnSubmittedAt: string | null
  rejectionStage?: LoanStatus | null
  returnPhotoPaths?: string[]
  returnPhotos?: DamagePhoto[]
  isArchived?: boolean
  archivedAt?: string | null
  archiveReason?: string | null
}
