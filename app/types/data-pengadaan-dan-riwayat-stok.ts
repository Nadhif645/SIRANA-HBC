// Mendefinisikan data perubahan stok inventaris dan alur permintaan pengadaan barang.
// Perubahan nilai stok/minimum dengan nilai sebelum-sesudah, alasan, pelaku, dan status arsip.
export interface InventoryStockHistory {
  id: number
  itemId: string | null
  itemName: string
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
