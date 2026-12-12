// Menampilkan daftar laporan, filter arsip, bukti, progres, dan tindakan sesuai peran.

import { useState } from 'react'
import Image from 'next/image'
import { ClipboardList, FileText, ImagePlus, Plus, Trash2 } from 'lucide-react'
import { useAppDialogs } from '@/app/dialog-provider'
import { EmptyState } from '@/app/components/empty-state'
import { KontrolPaginasi } from '@/app/components/kontrol-paginasi'
import { PageIntro } from '@/app/components/page-intro'
import { GuruRevisiLaporan } from '@/app/features/guru/guru-revisi-laporan'
import { ProgresLaporan } from '@/app/features/laporan/progres-laporan'
import { ReportExportActions } from '@/app/features/laporan/laporan-ekspor'
import type { DamageSeverity, TicketStatus } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { DamagePhoto, Ticket, TicketAuditEntry } from '@/app/types/data-laporan-kerusakan'

export function GuruDaftarLaporan({
  role,
  requesterId,
  tickets,
  audit,
  onArchive,
  onArchiveBatch,
  onNavigate,
  onDeleteTickets,
  onOpenPhoto,
  onReadReport,
  onStartRevision,
  onDeclineRevision,
  ticketLabels, ticketSteps, severityLabels, formatShortDate, statusClass, today,
}: {
  role: 'guru' | 'sarpras' | 'kepsek' | 'admin'
  requesterId: string
  tickets: Ticket[]
  audit: TicketAuditEntry[]
  onArchive: (id: string, archive: boolean) => Promise<void>
  onArchiveBatch: (ids: string[]) => Promise<boolean>
  onNavigate: (view: 'new-ticket') => void
  onDeleteTickets: (ids: string[], reason: string, confirmation: string) => Promise<boolean>
  onOpenPhoto: (name: string, photos: DamagePhoto[], index?: number) => void
  onReadReport: (path: string | null, name: string) => void
  onStartRevision: (ticket: Ticket) => void
  onDeclineRevision: (ticket: Ticket) => void
  ticketLabels: Record<TicketStatus, string>
  ticketSteps: TicketStatus[]
  severityLabels: Record<DamageSeverity, string>
  formatShortDate: (value: string) => string
  statusClass: (status: string) => string
  today: string
}) {
  const dialogs = useAppDialogs()
  const [archiveFilter, setArchiveFilter] = useState<'active' | 'archived'>('active')
  // Menentukan halaman aktif pada daftar laporan dengan maksimal sepuluh kartu.
  const [ticketListPage, setTicketListPage] = useState(1)
  // Guru dibatasi ke laporannya sendiri; reviewer/Admin memakai daftar yang sudah diizinkan server.
  const roleTickets = role === 'guru' ? tickets.filter((ticket) => ticket.requesterId === requesterId) : tickets
  const shown = roleTickets.filter((ticket) => ticket.isArchived === (archiveFilter === 'archived'))
  const ticketListPageSize = 10
  const ticketListPageCount = Math.max(1, Math.ceil(shown.length / ticketListPageSize))
  const activeTicketListPage = Math.min(ticketListPage, ticketListPageCount)
  const pagedTickets = shown.slice((activeTicketListPage - 1) * ticketListPageSize, activeTicketListPage * ticketListPageSize)
  const isAdmin = role === 'admin'
  // Ekspor mengikuti filter yang sedang tampil agar data unduhan sama dengan daftar di layar.
  const exportColumns = ['Nomor', 'Judul', 'Kategori', 'Fasilitas', 'Jumlah rusak', 'Nama ruangan', 'Lokasi', 'Tingkat kerusakan', 'Deskripsi', 'Pengaju', 'Tanggal', 'Status']
  const exportRows = shown.map((ticket) => [
    ticket.number, ticket.title, ticket.category, ticket.equipment,
    String(ticket.damagedQuantity ?? ''), ticket.roomName ?? '', ticket.location,
    ticket.damageSeverity ? severityLabels[ticket.damageSeverity] : '', ticket.description,
    ticket.requesterName, formatShortDate(ticket.createdAt), ticketLabels[ticket.status],
  ])
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([])
  const [selectedArchiveTicketIds, setSelectedArchiveTicketIds] = useState<string[]>([])
  const [deletingTickets, setDeletingTickets] = useState(false)
  const archivableTickets = archiveFilter === 'active' && (role === 'sarpras' || role === 'admin')
    ? shown.filter((ticket) => ['selesai', 'ditolak'].includes(ticket.status) && !ticket.isArchived)
    : []
  const archivableTicketsOnPage = pagedTickets.filter((ticket) => archivableTickets.some((eligible) => eligible.id === ticket.id))
  const visibleSelectedArchiveTicketIds = selectedArchiveTicketIds.filter((id) => roleTickets.some((ticket) => ticket.id === id && !ticket.isArchived && ['selesai', 'ditolak'].includes(ticket.status)))
  const allArchivableTicketsOnPageSelected = archivableTicketsOnPage.length > 0 && archivableTicketsOnPage.every((ticket) => visibleSelectedArchiveTicketIds.includes(ticket.id))
  const allTicketsSelected = shown.length > 0 && shown.every((ticket) => selectedTicketIds.includes(ticket.id))
  const visibleSelectedTicketIds = selectedTicketIds.filter((id) => shown.some((ticket) => ticket.id === id))

  // Seleksi disimpan berdasarkan ID agar penghapusan massal tetap mengacu pada tiket yang tepat.
  function toggleTicketSelection(ticketId: string) {
    setSelectedTicketIds((current) => current.includes(ticketId)
      ? current.filter((id) => id !== ticketId)
      : [...current, ticketId])
  }

  function toggleAllTicketSelection() {
    setSelectedTicketIds((current) => allTicketsSelected
      ? current.filter((id) => !shown.some((ticket) => ticket.id === id))
      : [...new Set([...current, ...shown.map((ticket) => ticket.id)])])
  }

  // Memilih atau melepas semua laporan terminal yang dapat diarsipkan pada halaman ini.
  function toggleAllArchivableTicketsOnPage() {
    setSelectedArchiveTicketIds((current) => allArchivableTicketsOnPageSelected
      ? current.filter((id) => !archivableTicketsOnPage.some((ticket) => ticket.id === id))
      : [...new Set([...current, ...archivableTicketsOnPage.map((ticket) => ticket.id)])])
  }

  // Mengirim satu alasan untuk arsip batch laporan yang dipilih.
  async function archiveSelectedTickets() {
    if (visibleSelectedArchiveTicketIds.length && await onArchiveBatch(visibleSelectedArchiveTicketIds)) {
      setSelectedArchiveTicketIds((current) => current.filter((id) => !visibleSelectedArchiveTicketIds.includes(id)))
    }
  }

  // Penghapusan permanen meminta alasan dan konfirmasi sebelum memanggil aksi server.
  async function deleteSelectedTickets() {
    if (visibleSelectedTicketIds.length === 0 || deletingTickets) return
    const reason = await dialogs.prompt({ title: 'Hapus laporan permanen', message: 'Tuliskan alasan penghapusan permanen.', inputLabel: 'Alasan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Penghapusan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' })
    if (!reason) return
    const confirmation = await dialogs.prompt({ title: 'Konfirmasi penghapusan', message: 'Tindakan ini tidak dapat dibatalkan. Ketik DELETE untuk melanjutkan.', inputLabel: 'Ketik DELETE', matchValue: 'DELETE', matchLabel: 'Teks konfirmasi harus sama persis dengan DELETE.' })
    if (!confirmation) return
    setDeletingTickets(true)
    try {
      const deleted = await onDeleteTickets(visibleSelectedTicketIds, reason.trim(), confirmation)
      if (deleted) setSelectedTicketIds((current) => current.filter((id) => !visibleSelectedTicketIds.includes(id)))
    } finally {
      setDeletingTickets(false)
    }
  }

  // Halaman menyatukan filter, ekspor, daftar bukti/progres, dan tindakan berdasarkan peran.
  return (
    <div className="page-stack">
      <PageIntro
        title="Laporan kerusakan"
        description="Catat kerusakan fasilitas dan ikuti tahap pemeriksaannya sampai selesai."
        action={<div className="page-intro-actions"><ReportExportActions title="Laporan kerusakan" filename={`laporan-kerusakan-${today}.xlsx`} columns={exportColumns} rows={exportRows} />{role === 'guru' && <button className="button button-primary" onClick={() => onNavigate('new-ticket')}><Plus size={16} />Buat laporan</button>}</div>}
      />

      {/* Filter arsip tersedia untuk pengelola; penghapusan massal hanya muncul untuk Admin. */}
      {(isAdmin || role === 'sarpras') && <div className="ticket-bulk-actions">
        <label className="field"><span>Tampilan laporan</span><select value={archiveFilter} onChange={(event) => { setArchiveFilter(event.target.value as 'active' | 'archived'); setSelectedTicketIds([]); setSelectedArchiveTicketIds([]); setTicketListPage(1) }}><option value="active">Aktif</option><option value="archived">Diarsipkan</option></select></label>
      </div>}

      {(role === 'sarpras' || role === 'admin') && archiveFilter === 'active' && archivableTickets.length > 0 && <div className="ticket-bulk-actions"><label className="booking-select-control"><input type="checkbox" checked={allArchivableTicketsOnPageSelected} onChange={toggleAllArchivableTicketsOnPage} aria-label="Pilih semua laporan yang dapat diarsipkan pada halaman ini" /><span>Pilih halaman</span></label><button className="button button-quiet" type="button" onClick={() => { void archiveSelectedTickets() }} disabled={!visibleSelectedArchiveTicketIds.length}><span>Arsipkan terpilih{visibleSelectedArchiveTicketIds.length ? ` (${visibleSelectedArchiveTicketIds.length})` : ''}</span></button></div>}
      {isAdmin && archiveFilter === 'archived' && shown.length > 0 && <div className="ticket-bulk-actions">
        <label className="booking-select-control"><input type="checkbox" checked={allTicketsSelected} onChange={toggleAllTicketSelection} aria-label="Pilih semua laporan kerusakan" /><span>Pilih semua laporan</span></label>
        <button className="button button-danger" onClick={deleteSelectedTickets} disabled={visibleSelectedTicketIds.length === 0 || deletingTickets}><Trash2 size={15} />{deletingTickets ? 'Menghapus…' : `Hapus terpilih${visibleSelectedTicketIds.length > 0 ? ` (${visibleSelectedTicketIds.length})` : ''}`}</button>
      </div>}
      {shown.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Belum ada laporan kerusakan" description={role === 'guru' ? 'Buat laporan jika menemukan fasilitas yang perlu diperbaiki.' : 'Laporan yang dikirim Guru atau Wali Kelas akan tampil di sini.'} />
      ) : (
        <div className="ticket-list">
          {pagedTickets.map((ticket) => {
            return (
              <article className="panel ticket-card" key={ticket.id}>
                <div className="ticket-card-main">
                  <div className="ticket-number-line">{(role === 'sarpras' || role === 'admin') && archiveFilter === 'active' && archivableTicketsOnPage.some((row) => row.id === ticket.id) && <label className="ticket-select-control"><input type="checkbox" checked={visibleSelectedArchiveTicketIds.includes(ticket.id)} onChange={() => setSelectedArchiveTicketIds((current) => current.includes(ticket.id) ? current.filter((id) => id !== ticket.id) : [...current, ticket.id])} aria-label={`Pilih laporan ${ticket.number} untuk diarsipkan`} /><span>Pilih</span></label>}{isAdmin && archiveFilter === 'archived' && <label className="ticket-select-control"><input type="checkbox" checked={selectedTicketIds.includes(ticket.id)} onChange={() => toggleTicketSelection(ticket.id)} aria-label={`Pilih laporan ${ticket.number}`} /><span>Pilih</span></label>}<span>{ticket.number}</span><span className={statusClass(ticket.status)}>{ticketLabels[ticket.status]}</span>{ticket.status === 'menunggu_kepsek' && <span className="status status-green">Direkomendasikan Sarana Prasarana</span>}</div>
                  <h3>{ticket.title}</h3>
                  <p>{ticket.equipment} · Jumlah rusak: {ticket.damagedQuantity ?? '–'} · {ticket.roomName ? `${ticket.roomName} · ${ticket.location}` : ticket.location}</p>

                  <p className="ticket-description">{ticket.description}</p>
                  <div className="ticket-meta"><span>{ticket.category}</span>{ticket.damageSeverity && <span>Tingkat kerusakan: {severityLabels[ticket.damageSeverity]}</span>}<span>{formatShortDate(ticket.createdAt)}</span>{ticket.photos.length > 0 && <span className="photo-label"><ImagePlus size={13} /> {ticket.photos.length} foto terlampir</span>}</div>
                  {/* Bukti foto dan alasan penolakan ditampilkan berdampingan dengan progres laporan. */}
                  {(ticket.photos.length > 0 || ticket.status === 'ditolak') && <div className={`ticket-evidence-row${ticket.photos.length > 0 ? '' : ' ticket-evidence-row-no-photo'}`}>
                    {ticket.photos.length > 0 && <figure className="ticket-photo-frame"><div className="ticket-photo-grid">{ticket.photos.map((photo, index) => <button className="ticket-photo-button" key={photo.path} onClick={() => onOpenPhoto(ticket.equipment, ticket.photos, index)} aria-label={`Buka foto ${index + 1} dari ${ticket.photos.length} untuk ${ticket.equipment}`}><Image className="ticket-photo" src={photo.url} alt={`Bukti ${ticket.equipment}, foto ${index + 1}`} width={480} height={320} unoptimized /></button>)}</div><figcaption className="ticket-photo-caption"><ImagePlus size={14} aria-hidden="true" />{ticket.photos.length} foto bukti kerusakan <span>· Pilih untuk memperbesar</span></figcaption></figure>}
                    {ticket.status === 'ditolak' && <div className="ticket-rejection-panel"><span className="ticket-rejection-label">Alasan penolakan</span><strong>Ditolak pada tahap {ticketLabels[ticket.rejectionStage && ticket.rejectionStage !== 'ditolak' ? ticket.rejectionStage : 'menunggu_kepsek']}.</strong><p>{ticket.rejectionNote || 'Alasan belum dicatat.'}</p></div>}
                  </div>}
                  {ticket.sarprasReportPath && <button className="text-button report-link" onClick={() => onReadReport(ticket.sarprasReportPath ?? null, `Laporan Sarpras ${ticket.number}.pdf`)}><FileText size={14} />Baca laporan rekomendasi PDF</button>}
                  <ProgresLaporan status={ticket.status} rejectionStage={ticket.rejectionStage} steps={ticketSteps} labels={ticketLabels} />
                </div>
                <div className="ticket-card-side">
                  <div className="ticket-requester"><span>Pengaju</span><strong>{ticket.requesterName}</strong></div>
                  {/* Pengaju dapat merevisi laporan ditolak selama syarat revisi masih berlaku. */}
                  {role === 'guru' && ticket.requesterId === requesterId && <GuruRevisiLaporan
                    createdAt={ticket.createdAt} declinedAt={ticket.revisionDeclinedAt}
                    eligible={ticket.status === 'ditolak' && !ticket.isArchived && ticket.roomId !== null}
                    blockedReason={ticket.roomId === null ? 'Ruangan sudah dihapus, revisi tidak tersedia.' : undefined}
                    onRevise={() => onStartRevision(ticket)} onDecline={() => onDeclineRevision(ticket)}
                  />}
                  {(role === 'admin' || role === 'sarpras') && ['selesai', 'ditolak'].includes(ticket.status) && <button className="button button-quiet" onClick={() => onArchive(ticket.id, !ticket.isArchived)}>{ticket.isArchived ? 'Pulihkan arsip' : 'Arsipkan laporan'}</button>}
                  {/* Audit memperlihatkan tindakan sebelumnya yang masih tersedia untuk tiket ini. */}
                  {audit.some((entry) => entry.ticket_id === ticket.id) && <details className="ticket-audit"><summary>Riwayat tindakan</summary><ol>{audit.filter((entry) => entry.ticket_id === ticket.id).map((entry) => <li key={entry.id}><strong>{entry.action === 'status_changed' ? 'Status berubah' : entry.action === 'archived' ? 'Diarsipkan' : entry.action === 'restored' ? 'Dipulihkan' : entry.action === 'deleted' ? 'Dihapus permanen' : entry.action === 'created' ? 'Laporan dibuat' : 'Diperbarui'}</strong><span>{new Date(entry.occurred_at).toLocaleString('id-ID')} · {entry.actor_role ?? 'Akun dihapus'}</span>{entry.reason && <p>{entry.reason}</p>}</li>)}</ol></details>}
                </div>
              </article>
            )
          })}
        </div>
      )}
      {shown.length > 0 && <KontrolPaginasi totalItems={shown.length} currentPage={activeTicketListPage} pageSize={ticketListPageSize} onPageChange={setTicketListPage} label="Halaman daftar laporan kerusakan" />}
    </div>
  )
}




