// Menyusun ringkasan aktivitas dan pintasan sesuai peran pengguna.
import { ArrowRight, Archive, BookOpenCheck, Building2, CalendarDays, Check, ClipboardCheck, ClipboardList, Clock3, FilePlus2, ShieldCheck, Users } from 'lucide-react'
import { EmptyState } from '@/app/components/empty-state'
import { MetricCard } from '@/app/components/metric-card'
import { BarisLaporanRingkas } from '@/app/features/laporan/baris-laporan-ringkas'
import type { InventoryItem, Room } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { Ticket } from '@/app/types/data-laporan-kerusakan'
import type { TicketStatus } from '@/app/types/tipe-data-inventaris-dan-alur'

type DashboardRole = 'guru' | 'sarpras' | 'kepsek' | 'admin'
type DashboardViewName = 'reviews' | 'dataset' | 'new-ticket' | 'booking' | 'rooms' | 'accounts' | 'tickets'
type DashboardBooking = { id: string; roomId: string; date: string; start: string; end: string; requestedCapacity: number; purpose: string; letterId: string | null; letterName: string | null; roomNameSnapshot?: string | null; requester: string; requesterId: string | null; createdAt: string; status: 'diajukan_sarpras' | 'menunggu_kepsek' | 'disetujui' | 'ditolak' | 'dibatalkan'; rejectionNote?: string | null; rejectionStage?: 'diajukan_sarpras' | 'menunggu_kepsek' | 'disetujui' | 'ditolak' | 'dibatalkan' | null; sarprasReport?: string | null; sarprasReportPath?: string | null; revisionDeclinedAt: string | null; isArchived?: boolean; archivedAt?: string | null; archiveReason?: string | null }

export function RingkasanDashboard({
  role,
  tickets,
  bookings,
  rooms,
  accounts,
  inventoryItems,
  procurementRequests,
  now,
  pendingTickets,
  pendingBookings,
  onNavigate, roleLabel, currentRoomUse, statusClass, formatShortDate, ticketLabels,
}: {
  role: DashboardRole
  tickets: Ticket[]
  bookings: DashboardBooking[]
  rooms: Room[]
  accounts: { id: string; approvalStatus?: string }[]
  inventoryItems: InventoryItem[]
  procurementRequests: { itemId: string; status: string; requestedQuantity?: number }[]
  now: number
  pendingTickets: number
  pendingBookings: number
  onNavigate: (view: DashboardViewName) => void
  roleLabel: (role: DashboardRole) => string
  currentRoomUse: (room: Room, bookings: DashboardBooking[], now: number) => { label: string } | null
  statusClass: (status: string) => string
  formatShortDate: (value: string) => string
  ticketLabels: Record<TicketStatus, string>
}) {
  // Sambutan dan pintasan dibedakan menurut tanggung jawab masing-masing peran.
  const roleMessage: Record<DashboardRole, string> = {
    guru: 'Ajukan booking ruangan atau laporkan fasilitas yang perlu diperbaiki.',
    sarpras: 'Tinjau usulan masuk, lakukan verifikasi, lalu teruskan rekomendasi.',
    kepsek: 'Tinjau permintaan yang sudah direkomendasikan oleh Wakasek Sarpras.',
    admin: 'Kelola akun pengguna dan data ruangan sekolah.',
  }
  // Data tiket yang diterima sudah dibatasi oleh RLS dan pemuatan data halaman.
  const visibleTickets = role === 'guru' ? tickets : tickets
  const availableRoomCount = rooms.filter((room) => !room.isArchived && room.status === 'tersedia').length
  const pendingAccountCount = role === 'admin' ? accounts.filter((account) => account.approvalStatus === 'pending').length : 0

  // Dashboard menyusun ringkasan stok, metrik, pintasan peran, laporan terbaru, dan kondisi ruangan.
  return (
    <div className="page-stack">
      <section className="welcome-row">
        <div>
          <p className="date-line">SMP Habibi Bina Cendikia</p>
          <h2>Selamat datang</h2>
          <p className="welcome-copy">{roleMessage[role]}</p>
        </div>
        <span className="role-chip"><ShieldCheck size={15} />{roleLabel(role)}</span>
      </section>

      {/* Kepala Sekolah mendapat peringatan khusus untuk rekomendasi pengadaan yang menunggu keputusan. */}
      {role === 'kepsek' && procurementRequests.some((request) => request.status === 'menunggu_kepsek') && <div className="notice-card" role="status"><ClipboardCheck size={18} /><p>Ada {procurementRequests.filter((request) => request.status === 'menunggu_kepsek').length} rekomendasi pengadaan dari Wakasek Sarpras yang menunggu tinjauan.</p><button className="button button-quiet" onClick={() => onNavigate('reviews')}>Tinjau sekarang</button></div>}
      {pendingAccountCount > 0 && <div className="notice-card" role="status"><Users size={18} /><p>Ada {pendingAccountCount} pendaftaran akun yang menunggu persetujuan atau penolakan.</p><button className="button button-quiet" onClick={() => onNavigate('accounts')}>Tinjau akun</button></div>}
      {role === 'kepsek' && <section className="panel review-section"><div className="panel-heading"><div><h3>Ringkasan stok yang perlu ditinjau</h3><p>Barang yang tersedia sudah mencapai atau berada di bawah batas minimum.</p></div><button className="button button-quiet" onClick={() => onNavigate('dataset')}>Buka dataset</button></div>{inventoryItems.filter((item) => item.minimumStock > 0 && item.currentQuantity !== null && item.currentQuantity <= item.minimumStock).length === 0 ? <p className="dataset-empty">Belum ada barang di bawah batas stok minimum.</p> : <div className="review-list">{inventoryItems.filter((item) => item.minimumStock > 0 && item.currentQuantity !== null && item.currentQuantity <= item.minimumStock).map((item) => { const room = rooms.find((row) => row.id === item.roomId); const pending = procurementRequests.some((request) => request.itemId === item.id && ['menunggu_kepsek', 'disetujui'].includes(request.status)); return <article className="review-item" key={item.id}><div className="review-item-copy"><h4>{item.name} · {room?.name ?? 'Ruangan'}</h4><p>Tersedia {item.currentQuantity}, batas minimum {item.minimumStock}. Rusak {item.activeDamagedQuantity}, dipinjam {item.activeLoanedQuantity}.</p></div><span className={pending ? 'status status-muted' : 'status status-warning'}>{pending ? 'Usulan pengadaan sudah ada' : 'Perlu ditinjau'}</span></article>})}</div>}</section>}
      {/* Angka ringkasan disesuaikan dengan jenis tindakan yang relevan bagi peran aktif. */}
      <section className="metric-grid" aria-label="Ringkasan aktivitas">
        <MetricCard label="Laporan kerusakan" value={visibleTickets.length} detail="Data Supabase sesuai hak akses" icon={ClipboardList} />
        <MetricCard label="Booking ruangan" value={bookings.length} detail="Permintaan pada role ini" icon={CalendarDays} />
        <MetricCard label="Ruangan bisa diajukan" value={availableRoomCount} detail="Berdasarkan status data awal" icon={Building2} />
        {role === 'sarpras' && <MetricCard label="Menunggu tinjauan" value={pendingTickets + pendingBookings} detail="Laporan dan booking" icon={Clock3} />}
        {role === 'kepsek' && <MetricCard label="Menunggu keputusan" value={pendingTickets + pendingBookings + procurementRequests.filter((request) => request.status === 'menunggu_kepsek').length} detail="Laporan, booking, dan pengadaan" icon={BookOpenCheck} />}
        {role === 'admin' && <MetricCard label="Data ruangan" value={rooms.length} detail="Termasuk ruangan tentatif" icon={Building2} />}
        {role === 'admin' && <MetricCard label="Profil pengguna" value={accounts.length} detail="Termasuk yang menunggu persetujuan" icon={Users} />}
      </section>

      {/* Area aksi utama berbeda untuk Guru, Sarpras, Kepala Sekolah, dan Admin. */}
      {role === 'guru' ? (
        <section className="action-grid">
          <button className="action-card action-card-primary" onClick={() => onNavigate('new-ticket')}>
            <span className="action-icon"><FilePlus2 size={21} /></span>
            <span className="action-title">Laporkan kerusakan</span>
            <span className="action-description">Kirim laporan fasilitas beserta lokasi dan dokumentasi.</span>
            <span className="action-link">Buat laporan <ArrowRight size={15} /></span>
          </button>
          <button className="action-card" onClick={() => onNavigate('booking')}>
            <span className="action-icon action-icon-mint"><CalendarDays size={21} /></span>
            <span className="action-title">Booking ruangan</span>
            <span className="action-description">Periksa jadwal ruangan dan ajukan waktu penggunaan.</span>
            <span className="action-link">Lihat jadwal <ArrowRight size={15} /></span>
          </button>
        </section>
      ) : role === 'sarpras' ? (
        <section className="review-banner">
          <div className="review-banner-icon"><ClipboardCheck size={22} /></div>
          <div className="review-banner-copy">
            <h3>Daftar tinjauan Sarpras</h3>
            <p>Periksa usulan, verifikasi kondisi di lapangan, kirim rekomendasi, dan kelola data ruangan.</p>
          </div>
          <div className="admin-banner-actions">
            <button className="button button-primary" onClick={() => onNavigate('reviews')}>Buka tinjauan <ArrowRight size={16} /></button>
            <button className="button button-quiet" onClick={() => onNavigate('rooms')}>Kelola ruangan <Building2 size={16} /></button>
          </div>
        </section>
      ) : role === 'kepsek' ? (
        <section className="review-banner">
          <div className="review-banner-icon"><BookOpenCheck size={22} /></div>
          <div className="review-banner-copy">
            <h3>Persetujuan Kepala Sekolah</h3>
            <p>Permintaan yang tampil di sini sudah melewati rekomendasi Wakasek Sarpras.</p>
          </div>
          <button className="button button-primary" onClick={() => onNavigate('reviews')}>Lihat usulan <ArrowRight size={16} /></button>
        </section>
      ) : (
        <section className="review-banner">
          <div className="review-banner-icon"><Building2 size={22} /></div>
          <div className="review-banner-copy">
            <h3>Pengelolaan sekolah</h3>
            <p>Perbarui akun pengguna dan pastikan status ruangan sebelum booking dibuka.</p>
          </div>
          <div className="admin-banner-actions">
            <button className="button button-primary" onClick={() => onNavigate('accounts')}>Kelola akun <Users size={16} /></button>
            <button className="button button-quiet" onClick={() => onNavigate('rooms')}>Kelola ruangan <Building2 size={16} /></button>
          </div>
        </section>
      )}

      {/* Panel bawah merangkum laporan terbaru dan status pemakaian tiap ruangan. */}
      <section className="dashboard-lower">
        <div className="panel recent-panel">
          <div className="panel-heading">
            <div>
              <h3>Laporan terbaru</h3>
              <p>Perkembangan laporan kerusakan</p>
            </div>
            <button className="text-button" onClick={() => onNavigate('tickets')}>Lihat semua <ArrowRight size={14} /></button>
          </div>
          {visibleTickets.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Belum ada laporan" description="Laporan yang dibuat akan tampil di sini." />
          ) : (
            <div className="compact-list">
              {visibleTickets.slice(0, 4).map((ticket) => <BarisLaporanRingkas key={ticket.id} title={ticket.title} equipment={ticket.equipment} damagedQuantity={ticket.damagedQuantity} statusLabel={ticketLabels[ticket.status]} statusClassName={statusClass(ticket.status)} dateLabel={formatShortDate(ticket.createdAt)} />)}
            </div>
          )}
        </div>

        <div className="panel room-panel">
          <div className="panel-heading">
            <div>
              <h3>Ruangan untuk booking</h3>
              <p>Jam penggunaan sekolah: Senin sampai Minggu, 07.00–16.00</p>
            </div>
          </div>
          {rooms.filter((room) => !room.isArchived).map((room) => {
                    const currentUse = currentRoomUse(room, bookings, now)
            const status = currentUse?.label ?? (room.status === 'tersedia' ? 'Tersedia' : 'Tentatif')
            return <div className="room-mini" key={room.id}>
              <div className="room-mini-icon"><Building2 size={17} /></div>
              <div className="room-mini-copy">
                <strong>{room.name}</strong>
                <span>{room.location} · Kapasitas {room.capacity} orang</span>
              </div>
              <span className={currentUse ? 'room-status room-status-pending' : room.status === 'tersedia' ? 'room-status room-status-open' : 'room-status room-status-pending'}>
                {status}
              </span>
            </div>
          })}
        </div>
      </section>
    </div>
  )
}


