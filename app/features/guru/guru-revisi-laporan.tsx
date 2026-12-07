// Menampilkan pilihan revisi yang hanya tersedia dalam masa revisi pengajuan.
import { Check } from 'lucide-react'

interface GuruRevisiLaporanProps {
  createdAt: string
  declinedAt: string | null
  eligible: boolean
  blockedReason?: string
  onRevise: () => void
  onDecline: () => void
}

// Periksa batas revisi tiga hari berdasarkan waktu pembuatan dan penanda tidak revisi.
export function withinRevisionWindow(createdAt: string, declinedAt: string | null) {
  const age = Date.now() - new Date(createdAt).getTime()
  // Revisi hanya tersedia selama tiga hari sejak laporan dibuat dan belum dinyatakan tidak direvisi.
  return !declinedAt && Number.isFinite(age) && age >= 0 && age <= 3 * 24 * 60 * 60 * 1000
}

export function GuruRevisiLaporan({
  createdAt,
  declinedAt,
  eligible,
  blockedReason,
  onRevise,
  onDecline,
}: GuruRevisiLaporanProps) {
  // Pilih tampilan sesuai keputusan sebelumnya, kelayakan data, dan sisa masa revisi.
  const age = Date.now() - new Date(createdAt).getTime()
  if (declinedAt) return <div className="revision-choice"><span>Revisi</span><strong className="revision-declined-saved"><Check size={13} aria-hidden="true" />Tidak revisi</strong></div>
  if (!eligible || !withinRevisionWindow(createdAt, declinedAt)) {
    return <div className="revision-choice"><span>Revisi</span><small>{blockedReason ?? (age > 3 * 24 * 60 * 60 * 1000 ? 'Batas 3 hari lewat' : 'Sudah ditinjau')}</small></div>
  }
  return <div className="revision-choice"><span>Revisi</span><div>
    <button className="table-action revision-action-revise" type="button" onClick={onRevise}>Revisi</button>
    <button className="table-action revision-action-decline" type="button" onClick={onDecline}>Tidak revisi</button>
  </div></div>
}
