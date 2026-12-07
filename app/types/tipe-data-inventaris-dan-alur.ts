// Mendefinisikan status ruangan, laporan, tingkat kerusakan, inventaris, dan bukti foto.
export type RoomStatus = 'tersedia' | 'tentatif'

export type DamageSeverity = 'ringan' | 'sedang' | 'berat'

export type TicketStatus =
  | 'diajukan'
  | 'verifikasi_sarpras'
  | 'verifikasi_lapangan'
  | 'menunggu_kepsek'
  | 'proses_perbaikan'
  | 'selesai'
  | 'ditolak'

// Data ruang yang dipakai untuk pemetaan lokasi, kapasitas, kondisi, dan denah.
export interface Room {
  id: string
  code: string
  name: string
  location: string
  capacity: number
  status: RoomStatus
  isArchived: boolean
  occupiedFrom: string | null
  occupiedUntil: string | null
  facilities: string
  floorplanFloor?: 1 | 2 | 3 | null
  floorplanPosition?: 1 | 2 | 3 | null
}

// File foto lokal dan data URL pratinjau selama formulir laporan belum dikirim.
export interface PhotoSelection {
  name: string
  data: string
  file: File
}

// Stok barang dengan jumlah awal, tersedia, rusak aktif, dipinjam, dan batas minimum.
export interface InventoryItem {
  id: string
  roomId: string
  name: string
  quantity: number | null
  currentQuantity: number | null
  activeDamagedQuantity: number
  activeLoanedQuantity: number
  minimumStock: number
  isActive: boolean
}
