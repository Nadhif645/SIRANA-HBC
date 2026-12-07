// Menampilkan snapshot pengajuan lama dan lampiran dari arsip revisi untuk Admin.
import { useState } from 'react'
import { Archive, FileText, ImagePlus, Trash2 } from 'lucide-react'

export function AdminArsipRevisi({ archives, loading, error, onReadPhoto, onReadPdf, onDeleteHistory }: {
  archives: { id: number; submission_kind: 'ticket' | 'booking' | 'loan' | 'procurement'; submission_id: string; version_number: number; snapshot: Record<string, unknown>; archived_at: string }[]
  loading: boolean
  error: string
  onReadPhoto: (path: string, label: string) => void
  onReadPdf: (path: string, label: string) => void
  onDeleteHistory: (kind: 'revision_archive', ids: string[]) => Promise<boolean>
}) {
  const [selectedArchiveIds, setSelectedArchiveIds] = useState<number[]>([])
  const selectedVisibleIds = selectedArchiveIds.filter((id) => archives.some((archive) => archive.id === id))
  const allArchivesSelected = archives.length > 0 && archives.every((archive) => selectedVisibleIds.includes(archive.id))

  function toggleArchiveSelection(id: number) {
    setSelectedArchiveIds((current) => current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id])
  }

  function toggleAllArchives() {
    setSelectedArchiveIds(allArchivesSelected ? [] : archives.map((archive) => archive.id))
  }

  async function deleteSelectedArchives() {
    if (!selectedVisibleIds.length) return
    if (await onDeleteHistory('revision_archive', selectedVisibleIds.map(String))) setSelectedArchiveIds([])
  }

  // Label jenis pengajuan agar kode internal arsip terbaca oleh Admin.
  const kindLabels: Record<'ticket' | 'booking' | 'loan' | 'procurement', string> = {
    ticket: 'Laporan kerusakan',
    booking: 'Booking ruangan',
    loan: 'Peminjaman barang',
    procurement: 'Pengadaan barang',
  }

  // Tampilan membedakan status muat, error, arsip kosong, dan daftar arsip.
  return (
    <div className="page-stack">
      <section className="page-intro">
        <div><p className="eyebrow">KHUSUS ADMIN</p><h2>Arsip revisi</h2><p>Versi pengajuan sebelum direvisi tersimpan di sini dan tidak ditampilkan sebagai pengajuan aktif.</p></div>
      </section>
      {loading && <div className="loading-state" role="status">Memuat arsip revisi...</div>}
      {error && <p className="auth-message auth-error" role="alert">{error}</p>}
      {!loading && !error && archives.length === 0 && (
        <section className="panel empty-state"><div className="empty-icon"><Archive size={20} /></div><h3>Belum ada arsip revisi</h3><p>Versi sebelumnya akan muncul setelah pengajuan direvisi.</p></section>
      )}
      {!loading && !error && archives.length > 0 && (
        <>
        <div className="ticket-bulk-actions">
          <label className="booking-select-control"><input type="checkbox" checked={allArchivesSelected} onChange={toggleAllArchives} aria-label="Pilih semua arsip revisi" /><span>Pilih semua</span></label>
          <button className="button button-danger" type="button" onClick={() => { void deleteSelectedArchives() }} disabled={selectedVisibleIds.length === 0}><Trash2 size={15} />Hapus terpilih{selectedVisibleIds.length ? ` (${selectedVisibleIds.length})` : ''}</button>
        </div>
        <section className="revision-archive-list" aria-label="Daftar arsip revisi">
          {archives.map((archive) => {
            // Snapshot disimpan sebagai JSON; lampiran dinormalisasi sebelum dibuatkan tombol pratinjau.
            const snapshot = archive.snapshot
            const rawPhotos = Array.isArray(snapshot.photo_urls) ? snapshot.photo_urls : snapshot.photo_url ? [snapshot.photo_url] : []
            const photos = rawPhotos.filter((path): path is string => typeof path === 'string' && path.length > 0)
            const letterPath = typeof snapshot.letter_path === 'string' ? snapshot.letter_path : null
            return (
              <article className="panel revision-archive-card" key={archive.id}>
                <header>
                  <label className="booking-select-control"><input type="checkbox" checked={selectedVisibleIds.includes(archive.id)} onChange={() => toggleArchiveSelection(archive.id)} aria-label={`Pilih arsip ${kindLabels[archive.submission_kind]} versi ${archive.version_number}`} /></label>
                  <div><strong>{kindLabels[archive.submission_kind]} · Versi {archive.version_number}</strong><small>Diarsipkan {new Date(archive.archived_at).toLocaleString('id-ID')}</small></div>
                  <button className="button button-danger" type="button" onClick={() => { void onDeleteHistory('revision_archive', [String(archive.id)]) }}><Trash2 size={15} />Hapus arsip</button>
                </header>
                <p className="revision-archive-id">ID pengajuan: {archive.submission_id}</p>
                {letterPath && <button className="button button-quiet" type="button" onClick={() => onReadPdf(letterPath, `Surat booking versi ${archive.version_number}.pdf`)}><FileText size={15} />Buka surat lama</button>}
                {photos.length > 0 && <div className="revision-archive-attachments">{photos.map((path, index) => <button className="button button-quiet" type="button" key={path} onClick={() => onReadPhoto(path, `Foto lama versi ${archive.version_number} · ${index + 1}`)}><ImagePlus size={15} />Foto lama {index + 1}</button>)}</div>}
                {!letterPath && photos.length === 0 && <p className="revision-archive-no-attachments">Tidak ada lampiran pada versi ini.</p>}
                {/* JSON lengkap tetap tersedia untuk memeriksa nilai snapshot asli pengajuan. */}
                <details className="revision-archive-details"><summary>Lihat data versi sebelumnya</summary><pre>{JSON.stringify(snapshot, null, 2)}</pre></details>
              </article>
            )
          })}
        </section>
        </>
      )}
    </div>
  )
}

