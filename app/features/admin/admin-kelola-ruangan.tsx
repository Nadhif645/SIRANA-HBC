// Mengelola data ruangan, status penggunaan, dan audit penghapusan permanen.

import { useState, type FormEvent } from 'react'
import { Archive, Building2, Clock3, FileText, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { EmptyState } from '@/app/components/empty-state'
import { KontrolPaginasi } from '@/app/components/kontrol-paginasi'
import { PageIntro } from '@/app/components/page-intro'
import { ReportExportActions } from '@/app/features/laporan/laporan-ekspor'

interface AdminRoom { id: string; code: string; name: string; location: string; capacity: number; status: 'tersedia' | 'tentatif'; isArchived: boolean; occupiedFrom: string | null; occupiedUntil: string | null; facilities: string; floorplanFloor?: 1 | 2 | 3 | null; floorplanPosition?: 1 | 2 | 3 | null }
interface RoomDeletionAuditEntry { id: number; roomId: string; roomName: string; roomCode: string; reason: string; actorId: string | null; actorName: string; actorRole: 'admin'; beforeData: Record<string, unknown>; occurredAt: string; isArchived: boolean; archivedAt: string | null; archivedBy: string | null; archiveReason: string | null }

export function AdminKelolaRuangan({
  rooms,
  role,
  deletionAudit,
  deletionAuditError,
  onHideDeletionAuditEntry,
  onArchiveDeletionAuditEntry,
  onArchiveDeletionAuditEntriesBatch,
  now,
  onToggle,
  onAdd,
  onUpdateRoom,
  onDelete,
  onSetArchived,
  getArchiveBlockers,
  onSetOccupancy,
  onClearOccupancy,
  roomFloorplanFloor,
  roomFloorplanPosition,
  formatLocalDateTime,
  toLocalDateTime,
  todayLocal,
}: {
  rooms: AdminRoom[]
  role: 'guru' | 'sarpras' | 'kepsek' | 'admin'
  deletionAudit: RoomDeletionAuditEntry[]
  deletionAuditError: string
  onHideDeletionAuditEntry: (id: number) => Promise<void>
  onArchiveDeletionAuditEntry: (id: number, archive: boolean) => Promise<void>
  onArchiveDeletionAuditEntriesBatch: (ids: number[]) => Promise<boolean>
  now: number
  onToggle: (id: string) => void
  onAdd: (event: FormEvent<HTMLFormElement>) => void
  onUpdateRoom: (id: string, event: FormEvent<HTMLFormElement>) => Promise<boolean>
  onDelete: (id: string) => Promise<void>
  onSetArchived: (id: string, isArchived: boolean) => void
  getArchiveBlockers: (id: string) => string[]
  onSetOccupancy: (id: string, event: FormEvent<HTMLFormElement>) => void
  onClearOccupancy: (id: string) => void
  roomFloorplanFloor: (name: string, location?: string, floor?: 1 | 2 | 3 | null) => 1 | 2 | 3 | null
  roomFloorplanPosition: (name: string, position?: 1 | 2 | 3 | null) => 1 | 2 | 3 | null
  formatLocalDateTime: (value: string) => string
  toLocalDateTime: (value: Date) => string
  todayLocal: () => string
}) {
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null)
  const [showArchivedDeletionAudit, setShowArchivedDeletionAudit] = useState(false)
  const [selectedDeletionAuditIds, setSelectedDeletionAuditIds] = useState<number[]>([])
  // Menentukan halaman aktif pada daftar audit dengan maksimal sepuluh baris.
  const [deletionAuditPage, setDeletionAuditPage] = useState(1)
  // Filter ini memisahkan entri audit aktif dari entri yang telah diarsipkan.
  const visibleDeletionAudit = deletionAudit.filter((entry) => entry.isArchived === showArchivedDeletionAudit)
  const deletionAuditPageSize = 10
  const deletionAuditPageCount = Math.max(1, Math.ceil(visibleDeletionAudit.length / deletionAuditPageSize))
  const activeDeletionAuditPage = Math.min(deletionAuditPage, deletionAuditPageCount)
  const pagedDeletionAudit = visibleDeletionAudit.slice((activeDeletionAuditPage - 1) * deletionAuditPageSize, activeDeletionAuditPage * deletionAuditPageSize)
  const selectableDeletionAudit = !showArchivedDeletionAudit ? visibleDeletionAudit.filter((entry) => !entry.isArchived) : []
  const selectableDeletionAuditOnPage = pagedDeletionAudit.filter((entry) => selectableDeletionAudit.some((eligible) => eligible.id === entry.id))
  const visibleSelectedDeletionAuditIds = selectedDeletionAuditIds.filter((id) => visibleDeletionAudit.some((entry) => entry.id === id && !entry.isArchived))
  const allSelectableDeletionAuditSelected = selectableDeletionAuditOnPage.length > 0 && selectableDeletionAuditOnPage.every((entry) => visibleSelectedDeletionAuditIds.includes(entry.id))

  // Select atau lepas seluruh entri aktif pada halaman yang sedang dibaca.
  function toggleAllDeletionAuditOnPage() {
    setSelectedDeletionAuditIds((current) => allSelectableDeletionAuditSelected
      ? current.filter((id) => !selectableDeletionAuditOnPage.some((entry) => entry.id === id))
      : [...new Set([...current, ...selectableDeletionAuditOnPage.map((entry) => entry.id)])])
  }

  // Semua entri pilihan memakai satu alasan melalui RPC batch.
  async function archiveSelectedDeletionAudit() {
    if (visibleSelectedDeletionAuditIds.length && await onArchiveDeletionAuditEntriesBatch(visibleSelectedDeletionAuditIds)) {
      setSelectedDeletionAuditIds((current) => current.filter((id) => !visibleSelectedDeletionAuditIds.includes(id)))
    }
  }

  // Tutup mode edit hanya setelah halaman induk mengonfirmasi penyimpanan berhasil.
  async function submitRoomEdit(roomId: string, event: FormEvent<HTMLFormElement>) {
    const saved = await onUpdateRoom(roomId, event)
    if (saved) setEditingRoomId(null)
  }

  // Halaman menyatukan kartu ruangan, audit penghapusan, dan formulir penambahan ruangan.
  return (
    <div className="page-stack">
      <PageIntro title="Data ruangan" description="Sarpras dapat mengarsipkan atau memulihkan ruangan. Hanya Admin yang dapat menghapus permanen ruangan terarsip, dengan alasan dan catatan audit." />
      <section className="room-admin-grid">
        {/* Setiap kartu memilih antara formulir edit dan ringkasan kondisi ruangan. */}
        {rooms.map((room) => <article className="panel room-admin-card" key={room.id}>
          <div className="room-admin-top"><span className="room-large-icon"><Building2 size={21} /></span><span className={room.isArchived ? 'room-status room-status-archived' : room.status === 'tersedia' ? 'room-status room-status-open' : 'room-status room-status-pending'}>{room.isArchived ? 'Diarsipkan' : room.status === 'tersedia' ? 'Tersedia' : 'Tentatif'}</span></div>
          {editingRoomId === room.id ? (
            <form className="room-edit-form" onSubmit={(event) => submitRoomEdit(room.id, event)}>
              <label className="field"><span>Nama ruangan</span><input name="name" defaultValue={room.name} required /></label>
              <label className="field"><span>Kode ruang</span><input name="code" defaultValue={room.code} required /></label>
              <label className="field"><span>Lokasi gedung</span><input name="location" defaultValue={room.location.replace(/(?:[,;]\s*|\s+)?(?:lantai|lt\.?)\s*[123]\b/ig, '').replace(/[,;]\s*$/, '').trim()} placeholder="Contoh: Gedung B" required /></label>
              <label className="field"><span>Lantai</span><select name="floor" defaultValue={roomFloorplanFloor(room.name, room.location, room.floorplanFloor) ?? 1}><option value="1">Lantai 1</option><option value="2">Lantai 2</option><option value="3">Lantai 3</option></select></label>
              <label className="field"><span>Posisi denah</span><select name="position" defaultValue={roomFloorplanPosition(room.name, room.floorplanPosition) ?? 1}><option value="1">1 · Kiri</option><option value="2">2 · Tengah</option><option value="3">3 · Kanan</option></select></label>
              <label className="field"><span>Kapasitas</span><input name="capacity" type="number" min="1" step="1" defaultValue={room.capacity} required /></label>
              <label className="field room-edit-facilities"><span>Fasilitas</span><input name="facilities" defaultValue={room.facilities === 'Belum dicantumkan.' ? '' : room.facilities} placeholder="Contoh: AC, proyektor, papan tulis" /></label>
              <div className="room-edit-actions">
                <button className="button button-primary" type="submit">Simpan perubahan</button>
                <button className="button button-quiet" type="button" onClick={() => setEditingRoomId(null)}>Batal</button>
              </div>
            </form>
          ) : <>
            <h3>{room.name}</h3><p>{room.location}</p>
            <div className="room-admin-details"><span>Kode</span><strong>{room.code}</strong><span>Kapasitas</span><strong>{room.capacity} orang</strong><span>Fasilitas</span><strong>{room.facilities}</strong></div>
            <button className="button button-quiet button-wide" onClick={() => setEditingRoomId(room.id)}>Edit data ruangan</button>
          </>}
          {/* Ruangan aktif dapat diberi jadwal manual, status, dan tindakan arsip. */}
          {!room.isArchived && <>
            {room.occupiedFrom && room.occupiedUntil && new Date(room.occupiedUntil).getTime() > now && <p className="room-occupancy-status">Pemakaian tercatat sampai {formatLocalDateTime(room.occupiedUntil)}.</p>}
            <form className="room-occupancy-form" onSubmit={(event) => onSetOccupancy(room.id, event)}>
              <label className="field"><span>Terpakai sampai</span><input name="occupiedUntil" type="datetime-local" min={toLocalDateTime(new Date(now))} defaultValue={room.occupiedUntil ?? ''} required /></label>
              <button className="button button-quiet button-wide" type="submit"><Clock3 size={15} />Simpan waktu</button>
            </form>
            {room.occupiedUntil && <button className="button button-quiet button-wide" onClick={() => onClearOccupancy(room.id)}>Hapus jadwal terpakai</button>}
            <button className={room.status === 'tersedia' ? 'button button-quiet button-wide' : 'button button-primary button-wide'} onClick={() => onToggle(room.id)}>
              {room.status === 'tersedia' ? 'Tandai perlu konfirmasi' : 'Konfirmasi tersedia'}
            </button>
            {(() => {
              // Tampilkan alasan blocker dan nonaktifkan arsip sampai workflow selesai.
              const blockers = getArchiveBlockers(room.id)
              return <>
                {blockers.length > 0 && <p className="source-note" role="status">Belum dapat diarsipkan: {blockers.join('; ')}.</p>}
                <button className="button button-quiet button-wide" disabled={blockers.length > 0} title={blockers.length ? blockers.join('; ') : undefined} onClick={() => onSetArchived(room.id, true)}><Archive size={15} />Arsipkan ruangan</button>
              </>
            })()}
          </>}
          {room.isArchived && <button className="button button-quiet button-wide" onClick={() => onSetArchived(room.id, false)}><RotateCcw size={15} />Pulihkan ruangan</button>}
          {role === 'admin' && room.isArchived && <button className="button button-danger button-wide" onClick={() => { void onDelete(room.id) }}><Trash2 size={15} />Hapus permanen</button>}
        </article>)}
      </section>
      {/* Audit mempertahankan snapshot ruangan yang telah dihapus dan mendukung filter/ekspor. */}
      <section className="panel review-section">
        <div className="panel-heading"><div><h3>Daftar penghapusan permanen ruangan</h3><p>Snapshot data ruangan sebelum dihapus, alasan, Admin yang menghapus, dan waktu tindakan. Daftar ini dapat dilihat Sarpras dan Admin.</p></div>
          <div className="dataset-item-actions">
            <button className="button button-quiet" type="button" aria-pressed={showArchivedDeletionAudit} onClick={() => { setShowArchivedDeletionAudit((value) => !value); setSelectedDeletionAuditIds([]); setDeletionAuditPage(1) }}>{showArchivedDeletionAudit ? 'Lihat daftar aktif' : 'Lihat arsip'}</button>
            <ReportExportActions title={`Daftar penghapusan ruangan${showArchivedDeletionAudit ? ', arsip' : ''}`} filename={`daftar-penghapusan-ruangan-${showArchivedDeletionAudit ? 'arsip-' : ''}${todayLocal()}.xlsx`} columns={['Waktu', 'Nama ruangan', 'Kode', 'Lokasi', 'Kapasitas', 'Fasilitas', 'Alasan hapus', 'Pelaku', 'Status daftar', 'Alasan arsip']} rows={visibleDeletionAudit.map((entry) => [new Date(entry.occurredAt).toLocaleString('id-ID'), entry.roomName, entry.roomCode, String(entry.beforeData.location ?? ''), String(entry.beforeData.capacity ?? ''), String(entry.beforeData.facilities ?? ''), entry.reason, entry.actorName, entry.isArchived ? 'Diarsipkan' : 'Aktif', entry.archiveReason ?? ''])} />
          </div>
        </div>
        {!showArchivedDeletionAudit && selectableDeletionAudit.length > 0 && <div className="ticket-bulk-actions"><label className="booking-select-control"><input type="checkbox" checked={allSelectableDeletionAuditSelected} onChange={toggleAllDeletionAuditOnPage} aria-label="Pilih semua entri aktif pada halaman ini" /><span>Pilih halaman</span></label><button className="button button-quiet" type="button" onClick={() => { void archiveSelectedDeletionAudit() }} disabled={!visibleSelectedDeletionAuditIds.length}>Arsipkan terpilih{visibleSelectedDeletionAuditIds.length ? ` (${visibleSelectedDeletionAuditIds.length})` : ''}</button></div>}
        {deletionAuditError ? <p className="auth-message auth-error" role="alert">{deletionAuditError}</p> : visibleDeletionAudit.length === 0 ? <EmptyState icon={FileText} title={showArchivedDeletionAudit ? 'Belum ada entri yang diarsipkan' : 'Belum ada ruangan yang dihapus permanen'} description={showArchivedDeletionAudit ? 'Entri yang diarsipkan Sarpras atau Admin akan muncul di sini.' : 'Catatan penghapusan permanen akan muncul di daftar ini.'} /> : <div className="table-wrap"><table><thead><tr>{!showArchivedDeletionAudit && <th scope="col"><span className="visually-hidden">Pilih</span></th>}<th scope="col">Waktu</th><th scope="col">Nama ruangan</th><th scope="col">Kode</th><th scope="col">Lokasi</th><th scope="col">Kapasitas</th><th scope="col">Alasan hapus</th><th scope="col">Pelaku</th><th scope="col">Peran</th>{showArchivedDeletionAudit && <th scope="col">Alasan arsip</th>}<th scope="col">Status</th><th scope="col">Kelola</th></tr></thead><tbody>{pagedDeletionAudit.map((entry) => <tr key={entry.id}>{!showArchivedDeletionAudit && <td className="booking-select-cell">{!entry.isArchived && <input type="checkbox" checked={visibleSelectedDeletionAuditIds.includes(entry.id)} onChange={() => setSelectedDeletionAuditIds((current) => current.includes(entry.id) ? current.filter((id) => id !== entry.id) : [...current, entry.id])} aria-label={`Pilih audit penghapusan ruangan ${entry.roomName}`} />}</td>}<td>{new Date(entry.occurredAt).toLocaleString('id-ID')}</td><td>{entry.roomName}</td><td>{entry.roomCode}</td><td>{String(entry.beforeData.location ?? '')}</td><td>{String(entry.beforeData.capacity ?? '')}</td><td>{entry.reason}</td><td>{entry.actorName}</td><td>Admin</td>{showArchivedDeletionAudit && <td>{entry.archiveReason ?? '—'}</td>}<td>{entry.isArchived ? 'Diarsipkan' : 'Aktif'}</td><td><div className="dataset-item-actions"><button className="table-action" type="button" onClick={() => { void onArchiveDeletionAuditEntry(entry.id, !entry.isArchived) }}>{entry.isArchived ? 'Pulihkan' : 'Arsipkan'}</button>{role === 'admin' && entry.isArchived && <button className="table-action table-action-danger" type="button" onClick={() => { void onHideDeletionAuditEntry(entry.id) }}>Hapus dari daftar</button>}</div></td></tr>)}</tbody></table></div>}
        {!deletionAuditError && visibleDeletionAudit.length > 0 && <KontrolPaginasi totalItems={visibleDeletionAudit.length} currentPage={activeDeletionAuditPage} pageSize={deletionAuditPageSize} onPageChange={setDeletionAuditPage} label="Halaman daftar penghapusan ruangan" />}
      </section>
      {/* Form ini membuat ruangan baru dan mengisi posisi denah awal. */}
      <section className="panel form-panel room-add-panel">
        <div className="panel-heading"><div><h3>Tambah data ruangan</h3><p>Pilih lantai agar ruangan baru muncul pada daftar denah. Ruangan yang belum punya posisi fisik akan ditandai belum dipetakan.</p></div></div>
        <form className="room-add-form" onSubmit={onAdd}>
          <label className="field"><span>Nama ruangan</span><input name="name" placeholder="Nama sesuai data sekolah" required /></label>
          <label className="field"><span>Kode ruang</span><input name="code" placeholder="Kode ruang" required /></label>
          <label className="field"><span>Lokasi gedung</span><input name="location" placeholder="Contoh: Gedung B" required /></label>
          <label className="field"><span>Lantai</span><select name="floor" defaultValue="1"><option value="1">Lantai 1</option><option value="2">Lantai 2</option><option value="3">Lantai 3</option></select></label>
          <label className="field"><span>Posisi denah</span><select name="position" defaultValue="1"><option value="1">1 · Kiri</option><option value="2">2 · Tengah</option><option value="3">3 · Kanan</option></select></label>
          <label className="field"><span>Kapasitas</span><input name="capacity" type="number" min="1" step="1" placeholder="0" required /></label>
          <label className="field"><span>Fasilitas</span><input name="facilities" placeholder="Contoh: AC, proyektor, papan tulis" /></label>
          <button className="button button-primary" type="submit"><Plus size={16} />Tambah ruangan</button>
        </form>
      </section>
      <p className="source-note">Data awal diambil dari PDF data prasarana SMP Habibi Bina Cendikia tahun ajaran 2026/2027 Ganjil. Fasilitas ruangan tidak diisi karena belum tercantum pada data yang diterima.</p>
    </div>
  )
}
