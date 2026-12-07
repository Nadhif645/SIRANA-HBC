// Mendefinisikan kategori penghapusan arsip dan snapshot revisi pengajuan.
export type ManagedHistoryKind = 'booking' | 'loan' | 'procurement' | 'revision_archive'

// Salinan versi pengajuan sebelum revisi untuk penelusuran oleh Admin.
export interface SubmissionRevisionArchive {
  id: number
  submission_kind: 'ticket' | 'booking' | 'loan' | 'procurement'
  submission_id: string
  version_number: number
  snapshot: Record<string, unknown>
  archived_at: string
  archived_by: string | null
}
