// Mendefinisikan status tahapan booking ruangan dan data pengajuan beserta jadwalnya.
export type BookingStatus =
  | 'diajukan_sarpras'
  | 'menunggu_kepsek'
  | 'disetujui'
  | 'ditolak'
  | 'dibatalkan'

// Data booking beserta jadwal, pemohon, dokumen, keputusan, dan metadata arsip.
export interface Booking {
  id: string
  roomId: string
  date: string
  start: string
  end: string
  requestedCapacity: number
  purpose: string
  letterId: string | null
  letterName: string | null
  roomNameSnapshot?: string | null
  requester: string
  requesterId: string | null
  createdAt: string
  status: BookingStatus
  rejectionNote?: string | null
  rejectionStage?: BookingStatus | null
  sarprasReport?: string | null
  sarprasReportPath?: string | null
  revisionDeclinedAt: string | null
  isArchived?: boolean
  archivedAt?: string | null
  archiveReason?: string | null
}
