// Mendefinisikan foto bukti, data laporan kerusakan, dan catatan audit tindakannya.
import type { DamageSeverity, TicketStatus } from '@/app/types/tipe-data-inventaris-dan-alur'

// Foto bukti menggunakan path Storage dan URL sementara untuk ditampilkan.
export interface DamagePhoto {
  name: string
  path: string
  url: string
}

// Satu tiket kerusakan beserta barang/ruangan, status alur, bukti, dan hasil rekomendasi.
export interface Ticket {
  id: string
  number: string
  isArchived: boolean
  title: string
  category: string
  equipment: string
  location: string
  roomId: string | null
  roomName: string | null
  inventoryItemId: string | null
  damagedQuantity: number | null
  damageSeverity: DamageSeverity | null
  description: string
  requesterId: string | null
  requesterName: string
  photos: DamagePhoto[]
  createdAt: string
  status: TicketStatus
  rejectionNote?: string | null
  rejectionStage?: TicketStatus | null
  sarprasReport?: string | null
  sarprasReportPath?: string | null
  revisionDeclinedAt: string | null
}

// Rekaman perubahan status atau tindakan yang ditampilkan sebagai jejak audit tiket.
export interface TicketAuditEntry {
  id: number
  ticket_id: string
  ticket_number: string
  action: string
  actor_role: string | null
  reason: string | null
  occurred_at: string
}
