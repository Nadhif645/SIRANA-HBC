// Menampilkan laporan, booking, dan pengadaan yang perlu ditinjau oleh pejabat terkait.
import { useState } from 'react'
import Image from 'next/image'
import { ArrowRight, Building2, CalendarDays, Check, ClipboardList, FileText, ImagePlus, TicketCheck, X } from 'lucide-react'
import { useAppDialogs } from '@/app/dialog-provider'
import { EmptyState } from '@/app/components/empty-state'
import { KontrolPaginasi } from '@/app/components/kontrol-paginasi'
import { PageIntro } from '@/app/components/page-intro'
import { RiwayatPengadaan } from '@/app/features/sarpras/sarpras-dataset'
import type { DamageSeverity, Room, TicketStatus, InventoryItem } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { DamagePhoto, Ticket } from '@/app/types/data-laporan-kerusakan'
import type { Booking, BookingStatus } from '@/app/types/data-booking-ruangan'
import type { ProcurementRequest } from '@/app/types/data-pengadaan-dan-riwayat-stok'

export function SarprasTinjauan({
  role,
  tickets,
  bookings,
  procurementRequests,
  inventoryItems,
  onReviewProcurement,
  onCompleteProcurement,
  rooms,
  onTicketUpdate,
  onBookingUpdate,
  onReadLetter,
  onReadReport,
  onPrepareTicketReport,
  onPrepareBookingReport,
  onOpenPhoto,
  onArchiveHistory,
  onArchiveBatch,
  onDeleteHistory, statusClass, ticketLabels, damageSeverityLabels, damageSeverityDescriptions, bookingLabels, formatDate, today,
}: {
  role: 'sarpras' | 'kepsek'
  tickets: Ticket[]
  bookings: Booking[]
  procurementRequests: ProcurementRequest[]
  inventoryItems: InventoryItem[]
  onReviewProcurement: (id: string, approve: boolean) => Promise<void>
  onCompleteProcurement: (id: string, quantity: number) => Promise<void>
  rooms: Room[]
  onTicketUpdate: (id: string, status: TicketStatus, damageSeverity?: DamageSeverity) => void
  onBookingUpdate: (id: string, status: BookingStatus) => void
  onReadLetter: (booking: Booking) => void
  onReadReport: (path: string | null, name: string) => void
  onPrepareTicketReport: (ticket: Ticket) => void
  onPrepareBookingReport: (booking: Booking) => void
  onOpenPhoto: (name: string, photos: DamagePhoto[], index?: number) => void
  onArchiveHistory: (kind: 'procurement', id: string, archive: boolean) => Promise<void>
  onArchiveBatch: (kind: 'procurement', ids: string[]) => Promise<boolean>
  onDeleteHistory: (kind: 'procurement', ids: string[]) => Promise<boolean>
  statusClass: (status: string) => string
  ticketLabels: Record<TicketStatus, string>
  damageSeverityLabels: Record<DamageSeverity, string>
  damageSeverityDescriptions: Record<DamageSeverity, string>
  bookingLabels: Record<BookingStatus, string>
  formatDate: (value: string) => string
  today: string
}) {
  const dialogs = useAppDialogs()
  const [severityDrafts, setSeverityDrafts] = useState<Record<string, DamageSeverity | ''>>({})
  // Menyimpan halaman antrean booking dengan maksimal sepuluh pengajuan per halaman.
  const [bookingPage, setBookingPage] = useState(1)
  const roomName = (id: string) => rooms.find((room) => room.id === id)?.name ?? 'Ruangan'
  // Setiap peran hanya melihat pengajuan yang sedang berada pada tahap tanggung jawabnya.
  const sarprasTickets = tickets.filter((ticket) => role === 'sarpras'
    ? ['diajukan', 'verifikasi_sarpras', 'verifikasi_lapangan', 'proses_perbaikan'].includes(ticket.status)
    : ticket.status === 'menunggu_kepsek')
  const sarprasBookings = bookings.filter((booking) => role === 'sarpras'
    ? booking.status === 'diajukan_sarpras'
    : booking.status === 'menunggu_kepsek')
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
  const bookingPageSize = 10
  const bookingPageCount = Math.max(1, Math.ceil(sarprasBookings.length / bookingPageSize))
  const activeBookingPage = Math.min(bookingPage, bookingPageCount)
  const pagedSarprasBookings = sarprasBookings.slice((activeBookingPage - 1) * bookingPageSize, activeBookingPage * bookingPageSize)
  const ticketAction: Partial<Record<TicketStatus, { label: string; next: TicketStatus }>> = {
    diajukan: { label: 'Mulai verifikasi', next: 'verifikasi_sarpras' },
    verifikasi_sarpras: { label: 'Catat verifikasi lapangan', next: 'verifikasi_lapangan' },
    verifikasi_lapangan: { label: 'Kirim ke Kepala Sekolah', next: 'menunggu_kepsek' },
    proses_perbaikan: { label: 'Tandai selesai', next: 'selesai' },
  }

  return (
    <div className="page-stack">
      {/* Antrean laporan, pengadaan, dan booking menampilkan tindakan sesuai peran aktif. */}
      <PageIntro
        title={role === 'sarpras' ? 'Tinjauan Wakasek Sarpras' : 'Persetujuan Kepala Sekolah'}
        description={role === 'sarpras' ? 'Verifikasi laporan dan berikan rekomendasi booking sebelum diteruskan.' : 'Tinjau permintaan yang sudah melewati rekomendasi Wakasek Sarpras.'}
      />
      <section className="panel review-section">
        <div className="panel-heading"><div><h3>{role === 'sarpras' ? 'Laporan untuk diverifikasi' : 'Usulan perbaikan'}</h3><p>Alur laporan: pengajuan Guru/Wali Kelas, verifikasi Sarpras, persetujuan Kepala Sekolah, perbaikan.</p></div></div>
        {sarprasTickets.length === 0 ? <EmptyState icon={TicketCheck} title="Tidak ada laporan untuk ditinjau" description="Laporan sesuai tahap peran ini akan tampil di sini." /> : (
          <div className="review-list">{sarprasTickets.map((ticket) => {
            const action = ticketAction[ticket.status]
            const canReject = role === 'sarpras' && ['diajukan', 'verifikasi_sarpras', 'verifikasi_lapangan'].includes(ticket.status)
            const selectedSeverity = severityDrafts[ticket.id] ?? ticket.damageSeverity ?? ''
            return <article className="review-item" key={ticket.id}>
              <div className="review-item-copy">
                <div className="ticket-number-line"><span>{ticket.number}</span><span className={statusClass(ticket.status)}>{ticketLabels[ticket.status]}</span>{ticket.status === 'menunggu_kepsek' && <span className="status status-green">Direkomendasikan Sarana Prasarana</span>}</div>
                <h4>{ticket.title}</h4><p>{ticket.equipment} · Jumlah rusak: {ticket.damagedQuantity ?? '–'} · {ticket.roomName ? `${ticket.roomName} · ${ticket.location}` : ticket.location}</p><p>{ticket.description}</p>
                {ticket.photos.length > 0 && <div className="ticket-photo-grid review-photo-grid">{ticket.photos.map((photo, index) => <button className="ticket-photo-button" key={photo.path} onClick={() => onOpenPhoto(ticket.equipment, ticket.photos, index)} aria-label={`Buka foto ${index + 1} dari ${ticket.photos.length} untuk ${ticket.equipment}`}><Image className="ticket-photo" src={photo.url} alt={`Bukti ${ticket.equipment}, foto ${index + 1}`} width={220} height={150} unoptimized /></button>)}</div>}
              </div>
              <div className="review-item-side">
                <div className="review-item-meta">
                  <div><span>Pengaju</span><strong>{ticket.requesterName}</strong></div>
                  {ticket.damageSeverity && <div><span>Tingkat kerusakan</span><strong className="review-severity-value">{damageSeverityLabels[ticket.damageSeverity]}</strong></div>}
                </div>
                <div className="review-item-actions review-ticket-actions">
                  {role === 'sarpras' && action && <>
                    {action.next === 'verifikasi_sarpras' && <label className="severity-select-field">
                      <span>Tingkat kerusakan</span>
                      <select aria-label={`Tingkat kerusakan laporan ${ticket.number}`} value={selectedSeverity} onChange={(event) => setSeverityDrafts((current) => ({ ...current, [ticket.id]: event.target.value as DamageSeverity | '' }))}>
                        <option value="">Pilih tingkat</option>
                        <option value="ringan">Ringan</option>
                        <option value="sedang">Sedang</option>
                        <option value="berat">Berat</option>
                      </select>
                      <div className="severity-guide" aria-label="Panduan tingkat kerusakan">
                        {(['ringan', 'sedang', 'berat'] as const).map((severity) => (
                          <div className={`severity-guide-item${selectedSeverity === severity ? ' is-selected' : ''}`} key={severity}>
                            <strong>{damageSeverityLabels[severity]}</strong>
                            <p>{damageSeverityDescriptions[severity]}</p>
                          </div>
                        ))}
                      </div>
                    </label>}
                    <button className="button button-primary" disabled={action.next === 'verifikasi_sarpras' && !selectedSeverity} onClick={() => action.next === 'menunggu_kepsek' ? onPrepareTicketReport(ticket) : onTicketUpdate(ticket.id, action.next, action.next === 'verifikasi_sarpras' ? selectedSeverity || undefined : undefined)}>{action.label}<ArrowRight size={15} /></button>
                  </>}
                  {canReject && <button className="button button-quiet" onClick={() => onTicketUpdate(ticket.id, 'ditolak')}><X size={15} />Tolak</button>}
                  {role === 'kepsek' && <>{ticket.sarprasReportPath && <button className="button button-quiet" onClick={() => onReadReport(ticket.sarprasReportPath ?? null, `Laporan Sarpras ${ticket.number}.pdf`)}><FileText size={15} />Laporan rekomendasi Sarana Prasarana</button>}<button className="button button-primary" onClick={() => onTicketUpdate(ticket.id, 'proses_perbaikan')}><Check size={15} />Setujui perbaikan</button><button className="button button-quiet" onClick={() => onTicketUpdate(ticket.id, 'ditolak')}><X size={15} />Tolak</button></>}
                </div>
              </div>
            </article>
          })}</div>
        )}
      </section>

      {role === 'kepsek' && <>
        <section className="panel review-section">
          <div className="panel-heading"><div><h3>Rekomendasi pengadaan stok</h3><p>Tinjau barang yang mencapai batas stok minimum. Persetujuan ini bukan pencatatan pembelian.</p></div></div>
          {procurementRequests.filter((request) => request.status === 'menunggu_kepsek').length === 0 ? <EmptyState icon={Building2} title="Tidak ada rekomendasi pengadaan" description="Sarpras akan mengirim rekomendasi saat stok mencapai batas minimum." /> : <div className="review-list">{procurementRequests.filter((request) => request.status === 'menunggu_kepsek').map((request) => { const item = inventoryItems.find((row) => row.id === request.itemId); return <article className="review-item" key={request.id}><div className="review-item-copy"><h4>{item?.name ?? request.itemNameSnapshot ?? 'Barang'}</h4><p>Sisa saat diajukan {request.stockAtRequest} dari batas minimum {request.minimumStockAtRequest}. Jumlah yang diusulkan: {request.requestedQuantity}.</p><p>{request.reason}</p></div><div className="review-item-actions"><button className="button button-primary" onClick={() => onReviewProcurement(request.id, true)}><Check size={15} />Setujui</button><button className="button button-quiet" onClick={() => onReviewProcurement(request.id, false)}><X size={15} />Tolak</button></div></article>})}</div>}
        </section>
      </>}
      <RiwayatPengadaan procurementRequests={procurementRequests} inventoryItems={inventoryItems} role={role} onArchive={onArchiveHistory} onArchiveBatch={onArchiveBatch} onDelete={onDeleteHistory} today={today} />
      {role === 'sarpras' && <section className="panel review-section"><div className="panel-heading"><div><h3>Pengadaan yang disetujui</h3><p>Catat jumlah barang setelah diterima agar stok dataset bertambah.</p></div></div>{procurementRequests.filter((request) => request.status === 'disetujui').length === 0 ? <EmptyState icon={Building2} title="Belum ada pengadaan disetujui" description="Pengadaan yang disetujui Kepala Sekolah akan tampil di sini." /> : <div className="review-list">{procurementRequests.filter((request) => request.status === 'disetujui').map((request) => { const item = inventoryItems.find((row) => row.id === request.itemId); return <article className="review-item" key={request.id}><div className="review-item-copy"><h4>{item?.name ?? request.itemNameSnapshot ?? 'Barang'}</h4><p>Jumlah disetujui: {request.requestedQuantity} unit.</p></div><div className="review-item-actions"><button className="button button-primary" onClick={async () => { const quantityText = await dialogs.prompt({ title: 'Catat barang diterima', message: `Usulan disetujui ${request.requestedQuantity} unit. Masukkan jumlah yang benar-benar diterima untuk menambah stok dataset.`, inputLabel: `Jumlah diterima, usulan ${request.requestedQuantity} unit` }); if (quantityText === null) return; const quantity = Number(quantityText); if (!Number.isInteger(quantity) || quantity < 1) { await dialogs.alert('Jumlah diterima harus berupa bilangan bulat minimal 1.'); return } await onCompleteProcurement(request.id, quantity) }}><Check size={15} />Catat barang diterima</button></div></article>})}</div>}</section>}
      <section className="panel review-section">
        <div className="panel-heading"><div><h3>{role === 'sarpras' ? 'Booking untuk direkomendasikan' : 'Booking untuk diputuskan'}</h3><p>Booking Guru/Wali Kelas, Senin sampai Minggu pukul 07.00–16.00. Waktu yang bertabrakan ditolak sebelum masuk daftar ini.</p></div></div>
        {sarprasBookings.length === 0 ? <EmptyState icon={CalendarDays} title="Tidak ada booking untuk ditinjau" description="Pengajuan booking akan tampil setelah dikirim." /> : (
          <div className="review-list">{pagedSarprasBookings.map((booking) => <article className="review-item" key={booking.id}>
            <div className="review-item-copy"><div className="ticket-number-line"><span>Permintaan ruangan</span><span className={statusClass(booking.status)}>{bookingLabels[booking.status]}</span>{booking.status === 'menunggu_kepsek' && <span className="status status-green">Direkomendasikan Sarana Prasarana</span>}</div><h4>{roomName(booking.roomId)}</h4><p>{formatDate(booking.date)} · {booking.start} sampai {booking.end}</p><p>{booking.requestedCapacity} orang diminta, kapasitas ruangan {rooms.find((room) => room.id === booking.roomId)?.capacity ?? 'tidak diketahui'} orang.</p><p>{booking.purpose}</p>{booking.status === 'ditolak' && booking.rejectionNote && <p className="rejection-note">Ditolak pada tahap {booking.rejectionStage ? bookingLabels[booking.rejectionStage] : 'persetujuan Kepala Sekolah'}. Alasan: {booking.rejectionNote}</p>}</div>
            <div className="review-item-side">
              <div className="review-item-meta"><div><span>Pengaju</span><strong>{booking.requester}</strong></div></div>
              <div className="review-item-actions review-booking-actions">
                {booking.letterId && <button className="button button-quiet" onClick={() => onReadLetter(booking)}><FileText size={15} />Baca surat PDF</button>}
                {role === 'kepsek' && booking.sarprasReportPath && <button className="button button-quiet" onClick={() => onReadReport(booking.sarprasReportPath ?? null, `Laporan Sarpras ${roomName(booking.roomId)}.pdf`)}><FileText size={15} />Laporan Sarpras PDF</button>}
                {role === 'sarpras' && <><button className="button button-primary" onClick={() => onPrepareBookingReport(booking)}><Check size={15} />Buat laporan dan rekomendasikan</button><button className="button button-quiet" onClick={() => onBookingUpdate(booking.id, 'ditolak')}><X size={15} />Tolak</button></>}
                {role === 'kepsek' && <><button className="button button-primary" onClick={() => onBookingUpdate(booking.id, 'disetujui')}><Check size={15} />Setujui</button><button className="button button-quiet" onClick={() => onBookingUpdate(booking.id, 'ditolak')}><X size={15} />Tolak</button></>}
              </div>
            </div>
          </article>)}</div>
        )}
        {sarprasBookings.length > 0 && <KontrolPaginasi totalItems={sarprasBookings.length} currentPage={activeBookingPage} pageSize={bookingPageSize} onPageChange={setBookingPage} label="Halaman daftar pengajuan booking" />}
      </section>
    </div>
  )
}