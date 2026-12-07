// Mendefinisikan identitas ruangan terhapus, alasan, pelaku, snapshot, dan status arsip audit.
// Snapshot sebelum ruangan dihapus beserta identitas pelaku dan metadata pengarsipan audit.
export interface RoomDeletionAuditEntry {
  id: number
  roomId: string
  roomName: string
  roomCode: string
  reason: string
  actorId: string | null
  actorName: string
  actorRole: 'admin'
  beforeData: Record<string, unknown>
  occurredAt: string
  isArchived: boolean
  archivedAt: string | null
  archivedBy: string | null
  archiveReason: string | null
}
