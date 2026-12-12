// Mendefinisikan data perubahan stok inventaris dan alur permintaan pengadaan barang.
// Perubahan nilai stok/minimum dengan nilai sebelum-sesudah, alasan, pelaku, dan status arsip.
// Satu set nilai Qty awal dan stok minimum yang berubah untuk sebuah barang.
export interface InventoryStockChange {
  itemId: string
  quantity: number
  minimumStock: number
}

export interface InventoryStockHistory {
  id: number
  itemId: string | null
  itemName: string
  // Nama ruangan disimpan sebagai snapshot agar tetap tersedia setelah barang dihapus.
  roomName: string | null
  quantityBefore: number
  quantityAfter: number
  minimumStockBefore: number
  minimumStockAfter: number
  reason: string
  action: 'added' | 'stock_updated' | 'archived' | 'restored' | 'deleted'
  actorId: string | null
  actorName: string
  actorRole: 'sarpras' | 'admin' | 'kepsek'
  occurredAt: string
  isArchived: boolean
  archivedAt: string | null
  archivedBy: string | null
  archiveReason: string | null
}

// Usulan pengadaan beserta keputusan dan jumlah barang yang benar-benar diterima.
export interface ProcurementRequest {
  id: string
  itemId: string
  // Menjaga nama barang pada riwayat pengadaan setelah barang dihapus permanen.
  itemNameSnapshot?: string | null
  requestedBy: string
  requestedQuantity: number
  stockAtRequest: number
  minimumStockAtRequest: number
  reason: string
  status: 'menunggu_kepsek' | 'disetujui' | 'ditolak' | 'selesai'
  decisionNote: string | null
  receivedQuantity: number | null
  revisionDeclinedAt: string | null
  createdAt: string
  updatedAt: string
  isArchived?: boolean
  archivedAt?: string | null
  archiveReason?: string | null
}
