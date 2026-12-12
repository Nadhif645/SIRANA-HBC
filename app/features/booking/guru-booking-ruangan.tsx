// Mengelola pengajuan, jadwal, denah, dan riwayat booking ruangan.
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import Image from 'next/image'
import { Building2, CalendarDays, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { useAppDialogs } from '@/app/dialog-provider'
import { EmptyState } from '@/app/components/empty-state'
import { KontrolPaginasi } from '@/app/components/kontrol-paginasi'
import { PageIntro } from '@/app/components/page-intro'
import { GuruRevisiLaporan } from '@/app/features/guru/guru-revisi-laporan'
import { ReportExportActions } from '@/app/features/laporan/laporan-ekspor'
import type { Room } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { Booking, BookingStatus } from '@/app/types/data-booking-ruangan'

type BookingRole = 'guru' | 'sarpras' | 'kepsek' | 'admin'

export function GuruBookingRuangan({
  role,
  requesterId,
  rooms,
  bookings,

  bookingDate,
  bookingRoom,
  bookingStart,
  bookingEnd,
  bookingCapacity,
  bookingLetter,
  bookingSubmitting,
  now,
  slotRows,
  activeRoom,
  bookableRooms,
  onDateChange,
  onRoomChange,
  onStartChange,
  onEndChange,
  onCapacityChange,
  onLetterChange,
  onSubmit,
  onCancel,
  onDeleteBookings,
  onArchiveHistory,
  onArchiveBatch,
  onReadLetter,
  onReadReport,
  onStartRevision,
  onDeclineRevision,
  roomFloorplanFloor, roomFloorplanPosition, overlaps, findBookingConflict, roomOccupancyOverlaps, dateIsValid, today, roleLabel, formatDate, formatLocalDateTime, currentRoomUse, statusClass, bookingLabels, activeBookingStatuses,
}: {
  role: BookingRole
  requesterId: string
  rooms: Room[]
  bookings: Booking[]
  bookingDate: string
  bookingRoom: string
  bookingStart: string
  bookingEnd: string
  bookingCapacity: string
  bookingLetter: File | null
  bookingSubmitting: boolean
  now: number
  slotRows: { start: string; end: string; blocked: boolean; manualOccupancy: boolean; approvedBooking: boolean }[]
  activeRoom: Room | undefined
  bookableRooms: Room[]
  onDateChange: (value: string) => void
  onRoomChange: (value: string) => void
  onStartChange: (value: string) => void
  onEndChange: (value: string) => void
  onCapacityChange: (value: string) => void
  onLetterChange: (event: ChangeEvent<HTMLInputElement>) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onCancel: (id: string) => void
  onDeleteBookings: (ids: string[]) => Promise<boolean>
  onArchiveHistory: (kind: 'booking', id: string, archive: boolean) => Promise<void>
  onArchiveBatch: (kind: 'booking' | 'loan', ids: string[]) => Promise<boolean>
  onReadLetter: (booking: Booking) => void
  onReadReport: (path: string | null, name: string) => void
  onStartRevision: (booking: Booking) => void
  onDeclineRevision: (booking: Booking) => void
  roomFloorplanFloor: (name: string, location?: string, floor?: 1 | 2 | 3 | null) => 1 | 2 | 3 | null
  roomFloorplanPosition: (name: string, position?: 1 | 2 | 3 | null) => 1 | 2 | 3 | null
  overlaps: (startA: string, endA: string, startB: string, endB: string) => boolean
  findBookingConflict: (bookings: Booking[], roomId: string, date: string, start: string, end: string) => Booking | undefined
  roomOccupancyOverlaps: (room: Room, date: string, start: string, end: string) => boolean
  dateIsValid: (value: string) => boolean
  today: string
  roleLabel: (role: BookingRole) => string
  formatDate: (value: string) => string
  formatLocalDateTime: (value: string) => string
  currentRoomUse: (room: Room, bookings: Booking[], now: number) => { label: string } | null
  statusClass: (status: string) => string
  bookingLabels: Record<BookingStatus, string>
  activeBookingStatuses: Set<BookingStatus>
}) {
  const dialogs = useAppDialogs()
  const canRequest = role === 'guru'
  const isAdmin = role === 'admin'
  const [selectedBookingIds, setSelectedBookingIds] = useState<string[]>([])
  const [selectedArchiveBookingIds, setSelectedArchiveBookingIds] = useState<string[]>([])
  const [deletingBookings, setDeletingBookings] = useState(false)
  const [showArchivedHistory, setShowArchivedHistory] = useState(false)
  // Menentukan halaman aktif pada daftar pengajuan booking dengan batas sepuluh baris.
  const [bookingListPage, setBookingListPage] = useState(1)
  const [slotSelectionAnchor, setSlotSelectionAnchor] = useState<string | null>(null)
  const [selectedSlotRange, setSelectedSlotRange] = useState<{ start: string; end: string } | null>(null)
  const [slotSelectionPrevious, setSlotSelectionPrevious] = useState<{ start: string; end: string } | null>(null)
  const [slotSelectionError, setSlotSelectionError] = useState('')
  const activeRoomFloor = activeRoom ? roomFloorplanFloor(activeRoom.name, activeRoom.location, activeRoom.floorplanFloor) : null
  const [selectedFloor, setSelectedFloor] = useState<1 | 2 | 3>(activeRoomFloor ?? 1)

  // Denah mengikuti lantai ruangan yang dipilih tanpa memaksa pilihan ruangan berubah.
  useEffect(() => {
    if (activeRoomFloor) setSelectedFloor(activeRoomFloor)
  }, [activeRoom?.id, activeRoomFloor])

  // Pergantian tanggal atau ruangan membatalkan rentang slot yang dipilih sebelumnya.
  useEffect(() => {
    setSlotSelectionAnchor(null)
    setSelectedSlotRange(null)
    setSlotSelectionPrevious(null)
    setSlotSelectionError('')
  }, [bookingDate, bookingRoom])

  // Klik pertama memilih batas awal; klik berikutnya membentuk rentang tanpa melewati slot terisi.
  function selectScheduleSlot(slot: { start: string; end: string }) {
    setSlotSelectionError('')
    const isSelected = Boolean(selectedSlotRange
      && slot.start >= selectedSlotRange.start && slot.end <= selectedSlotRange.end)
    if (isSelected) {
      setSlotSelectionAnchor(null)
      setSelectedSlotRange(null)
      if (slotSelectionPrevious) {
        onStartChange(slotSelectionPrevious.start)
        onEndChange(slotSelectionPrevious.end)
      }
      setSlotSelectionPrevious(null)
      return
    }

    if (!slotSelectionAnchor) {
      setSlotSelectionPrevious({ start: bookingStart, end: bookingEnd })
      setSlotSelectionAnchor(slot.start)
      setSelectedSlotRange({ start: slot.start, end: slot.end })
      onStartChange(slot.start)
      onEndChange(slot.end)
      return
    }

    const anchorSlot = slotRows.find((row) => row.start === slotSelectionAnchor)
    if (!anchorSlot) {
      setSlotSelectionPrevious({ start: bookingStart, end: bookingEnd })
      setSlotSelectionAnchor(slot.start)
      setSelectedSlotRange({ start: slot.start, end: slot.end })
      onStartChange(slot.start)
      onEndChange(slot.end)
      return
    }

    const start = slot.start < slotSelectionAnchor ? slot.start : slotSelectionAnchor
    const end = slot.end > anchorSlot.end ? slot.end : anchorSlot.end
    const crossesBlockedSlot = slotRows.some((row) => row.blocked && overlaps(start, end, row.start, row.end))
    if (crossesBlockedSlot) {
      setSlotSelectionError('Rentang pilihan melewati jadwal yang sudah terisi. Pilih rentang lain.')
      return
    }

    setSlotSelectionAnchor(null)
    setSelectedSlotRange({ start, end })
    onStartChange(start)
    onEndChange(end)
  }
  // Guru hanya melihat booking miliknya; reviewer dapat memilih riwayat aktif atau arsip.
  const userBookings = (canRequest ? bookings.filter((booking) => booking.requesterId === requesterId) : bookings)
    .filter((booking) => canRequest || Boolean(booking.isArchived) === showArchivedHistory)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
  const bookingListPageSize = 10
  const bookingListPageCount = Math.max(1, Math.ceil(userBookings.length / bookingListPageSize))
  const activeBookingListPage = Math.min(bookingListPage, bookingListPageCount)
  const pagedUserBookings = userBookings.slice((activeBookingListPage - 1) * bookingListPageSize, activeBookingListPage * bookingListPageSize)
  const exportableBookings = userBookings.filter((booking) => booking.createdAt)
  const exportColumns = ['Ruangan', 'Lokasi', 'Pengaju', 'Tanggal', 'Mulai', 'Selesai', 'Kapasitas', 'Keperluan', 'Nama surat', 'Status', 'Catatan penolakan']
  const exportRows = exportableBookings.map((booking) => {
    const room = rooms.find((item) => item.id === booking.roomId)
    return [room?.name ?? 'Ruangan tidak ditemukan', room?.location ?? '', booking.requester,
      formatDate(booking.date), booking.start, booking.end, String(booking.requestedCapacity),
      booking.purpose, booking.letterName ?? '', bookingLabels[booking.status], booking.rejectionNote ?? '']
  })
  const displayRooms = rooms
  const selectedCapacity = Number(bookingCapacity) || 0
  const capacityFits = selectedCapacity > 0 && selectedCapacity <= (activeRoom?.capacity ?? 0)
  const bookingConflict = activeRoom
    ? findBookingConflict(bookings, activeRoom.id, bookingDate, bookingStart, bookingEnd)
    : undefined
  const reservationQueue = bookings
    .filter((booking) => booking.roomId === bookingRoom && booking.date === bookingDate && activeBookingStatuses.has(booking.status))
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
  const visibleReservationQueue = reservationQueue.filter((booking) =>
    booking.date !== today || booking.status !== 'disetujui' ||
    new Date(`${booking.date}T${booking.end}:00`).getTime() > now,
  )
  const manualOccupancyActive = Boolean(activeRoom?.occupiedFrom && activeRoom.occupiedUntil &&
    new Date(activeRoom.occupiedFrom).getTime() <= now && new Date(activeRoom.occupiedUntil).getTime() > now)
  const manualOccupancyTouchesDate = Boolean(activeRoom?.occupiedFrom && activeRoom.occupiedUntil &&
    activeRoom.occupiedFrom.slice(0, 10) <= bookingDate && activeRoom.occupiedUntil.slice(0, 10) >= bookingDate)
  const manualOccupancyConflict = Boolean(activeRoom && roomOccupancyOverlaps(activeRoom, bookingDate, bookingStart, bookingEnd))
  const selectedTimePassed = now > 0 && bookingDate === today &&
    new Date(`${bookingDate}T${bookingStart}:00`).getTime() <= now
  const floorplanFloor = selectedFloor
  const roomsOnFloor = rooms
    .filter((room) => !room.isArchived && room.status === 'tersedia'
      && roomFloorplanFloor(room.name, room.location, room.floorplanFloor) === floorplanFloor)
  const floorplanSlots = (floorplanFloor === 1 ? [
    { key: 'position-1', position: 1, left: '26.35%' },
    { key: 'position-2', position: 2, left: '49.8%' },
    { key: 'position-3', position: 3, left: '73.05%' },
  ] : [
    { key: 'position-1', position: 1, left: '11.35%' },
    { key: 'position-2', position: 2, left: '40.075%' },
    { key: 'position-3', position: 3, left: '68.8%' },
  ]).map((slot) => ({
    ...slot,
    style: { left: slot.left, top: '13.4%', width: '20%', height: '74.6%' },
  }))
  const floorplanAreas = floorplanSlots.map((slot) => ({
    ...slot,
    room: roomsOnFloor.find((candidate) => roomFloorplanPosition(candidate.name, candidate.floorplanPosition) === slot.position) ?? null,
  }))
  const assignedRoomIds = new Set(floorplanAreas.flatMap((area) => area.room ? [area.room.id] : []))
  const unmappedFloorplanRooms = roomsOnFloor.filter((room) => !assignedRoomIds.has(room.id))
  const archivableBookings = !canRequest && !showArchivedHistory && (role === 'sarpras' || isAdmin)
    ? userBookings.filter((booking) => ['disetujui', 'ditolak', 'dibatalkan'].includes(booking.status) && !booking.isArchived)
    : []
  const archivableBookingsOnPage = pagedUserBookings.filter((booking) => archivableBookings.some((eligible) => eligible.id === booking.id))
  const visibleSelectedArchiveBookingIds = selectedArchiveBookingIds.filter((id) => userBookings.some((booking) => booking.id === id && !booking.isArchived && ['disetujui', 'ditolak', 'dibatalkan'].includes(booking.status)))
  const allArchivableBookingsOnPageSelected = archivableBookingsOnPage.length > 0 && archivableBookingsOnPage.every((booking) => visibleSelectedArchiveBookingIds.includes(booking.id))
  const allBookingsSelected = userBookings.length > 0 && userBookings.every((booking) => selectedBookingIds.includes(booking.id))
  const visibleSelectedBookingIds = selectedBookingIds.filter((id) => userBookings.some((booking) => booking.id === id))

  // Pilihan batch hanya mencakup booking terminal yang terlihat di halaman aktif.
  function toggleAllArchivableBookingsOnPage() {
    setSelectedArchiveBookingIds((current) => allArchivableBookingsOnPageSelected
      ? current.filter((id) => !archivableBookingsOnPage.some((booking) => booking.id === id))
      : [...new Set([...current, ...archivableBookingsOnPage.map((booking) => booking.id)])])
  }

  // Satu alasan digunakan untuk semua booking terpilih dan backend memprosesnya atomik.
  async function archiveSelectedBookings() {
    if (visibleSelectedArchiveBookingIds.length && await onArchiveBatch('booking', visibleSelectedArchiveBookingIds)) {
      setSelectedArchiveBookingIds((current) => current.filter((id) => !visibleSelectedArchiveBookingIds.includes(id)))
    }
  }

  function toggleBookingSelection(bookingId: string) {
    setSelectedBookingIds((current) => current.includes(bookingId)
      ? current.filter((id) => id !== bookingId)
      : [...current, bookingId])
  }

  function toggleAllBookingSelection() {
    setSelectedBookingIds((current) => allBookingsSelected
      ? current.filter((id) => !userBookings.some((booking) => booking.id === id))
      : [...new Set([...current, ...userBookings.map((booking) => booking.id)])])
  }

  // Penghapusan riwayat perlu konfirmasi dan status loading agar aksi tidak terkirim berulang.
  async function deleteSelectedBookings() {
    if (visibleSelectedBookingIds.length === 0 || deletingBookings) return
    const confirmed = await dialogs.confirm(`Hapus ${visibleSelectedBookingIds.length} riwayat booking yang dipilih? Tindakan ini tidak dapat dibatalkan.`)
    if (!confirmed) return
    setDeletingBookings(true)
    try {
      const deleted = await onDeleteBookings(visibleSelectedBookingIds)
      if (deleted) setSelectedBookingIds((current) => current.filter((id) => !visibleSelectedBookingIds.includes(id)))
    } finally {
      setDeletingBookings(false)
    }
  }

  // Halaman menggabungkan formulir pengajuan, pemeriksaan jadwal, riwayat, dan referensi ruangan.
  return (
    <div className="page-stack">
      <PageIntro title="Booking ruangan" description="Pilih ruangan dan waktu yang tersedia. Permintaan akan direkomendasikan Wakasek Sarpras sebelum diputuskan Kepala Sekolah." />
      <div className="booking-layout">
        {/* Hanya Guru yang mendapat formulir pengajuan; peran lain melihat keterangan reviewer. */}
        <section className="panel booking-form-panel">
          <div className="panel-heading panel-heading-spaced">
            <div><h3>Ajukan penggunaan ruangan</h3><p>Jadwal operasional sekolah: Senin sampai Minggu, 07.00–16.00.</p></div>
            <span className="panel-icon"><CalendarDays size={19} /></span>
          </div>
          {canRequest ? (
            <form className="booking-form" onSubmit={onSubmit}>
              <label className="field">
                <span>Ruangan</span>
                <select value={bookingRoom} onChange={(event) => { setSlotSelectionAnchor(null); setSelectedSlotRange(null); setSlotSelectionPrevious(null); onRoomChange(event.target.value) }}>
                  {bookableRooms.map((room) => <option value={room.id} key={room.id}>{room.name}</option>)}
                  {bookableRooms.length === 0 && <option value="">Belum ada ruangan tersedia</option>}
                </select>
              </label>
              <label className="field">
                <span>Tanggal penggunaan</span>
                <input type="date" value={bookingDate} min={today} onChange={(event) => { setSlotSelectionAnchor(null); setSelectedSlotRange(null); setSlotSelectionPrevious(null); onDateChange(event.target.value) }} required />
              </label>
              <div className="field-row">
                <label className="field">
                  <span>Mulai</span>
                  <input type="time" name="start" value={bookingStart} step={60} onChange={(event) => { setSlotSelectionAnchor(null); setSelectedSlotRange(null); setSlotSelectionPrevious(null); onStartChange(event.target.value) }} required />
                </label>
                <label className="field">
                  <span>Selesai</span>
                  <input type="time" name="end" value={bookingEnd} step={60} onChange={(event) => { setSlotSelectionAnchor(null); setSelectedSlotRange(null); setSlotSelectionPrevious(null); onEndChange(event.target.value) }} required />
                </label>
              </div>
              <label className="field">
                <span>Kapasitas yang dibutuhkan</span>
                <input name="requestedCapacity" type="number" min="1" value={bookingCapacity} onChange={(event) => onCapacityChange(event.target.value)} required />
                <small>Kapasitas maksimal ruangan {activeRoom?.capacity ?? 0} orang.</small>
              </label>
              <label className="field">
                <span>Keperluan</span>
                <textarea name="purpose" rows={3} placeholder="Tuliskan kegiatan dan unit pemohon." required />
              </label>
              <label className="field">
                <span>Surat pengajuan <b>*</b><small>PDF, maksimal 8 MB</small></span>
                <span className="upload-control"><Upload size={17} /><span>{bookingLetter?.name ?? 'Pilih surat pengajuan PDF'}</span><input aria-label="Unggah surat pengajuan PDF" type="file" accept="application/pdf,.pdf" onChange={onLetterChange} required /></span>
              </label>
              <div className="form-note"><ShieldCheck size={16} />Surat PDF disimpan privat di Supabase dan hanya dapat dibaca pengaju serta reviewer yang berwenang.</div>
              <div className="schedule-footnote">Satu ruangan hanya dapat dipakai satu booking pada satu waktu. Booking yang masih ditinjau juga menahan jadwal. Pilih waktu per menit, booking berikutnya bisa dimulai setelah booking sebelumnya selesai.</div>
              <button className="button button-primary button-wide" type="submit" disabled={!activeRoom || bookingSubmitting}><CalendarDays size={16} />{bookingSubmitting ? 'Menyimpan surat…' : 'Ajukan booking'}</button>
            </form>
          ) : (
            <div className="notice-card"><ShieldCheck size={19} /><p>Pengajuan booking dibuat oleh Guru atau Wali Kelas. Sebagai {roleLabel(role)}, kamu dapat meninjau jadwal dan melihat status permintaan.</p></div>
          )}
        </section>

        {/* Jadwal memadukan denah ruangan, konflik, antrean aktif, dan slot waktu. */}
        <section className="panel schedule-panel">
          <div className="panel-heading">
            <div><h3>Ketersediaan jadwal</h3><p>{activeRoom?.name ?? 'Pilih ruangan'} · {formatDate(bookingDate)}</p></div>
          </div>
          {activeRoom && !activeRoomFloor && <p className="floorplan-unavailable">Denah untuk {activeRoom.name} belum tersedia.</p>}
          {rooms.some((room) => roomFloorplanFloor(room.name, room.location, room.floorplanFloor)) && <section className="booking-floorplan" aria-label={`Denah lantai ${floorplanFloor}`}>
            <div className="floorplan-heading">
              <span>Denah lantai</span>
              <div className="floorplan-controls" role="group" aria-label="Pilih lantai denah">
                {[1, 2, 3].map((floor) => <button key={floor} type="button" className={`floorplan-floor-button${selectedFloor === floor ? ' floorplan-floor-button-active' : ''}`} aria-pressed={selectedFloor === floor} onClick={() => setSelectedFloor(floor as 1 | 2 | 3)}>Lantai {floor}</button>)}
              </div>
              <strong>{activeRoomFloor === floorplanFloor ? activeRoom?.name : 'Pilih ruangan'}</strong>
            </div>
            <div className={`floorplan-canvas floorplan-canvas-${floorplanFloor}`}>
              <Image src={floorplanFloor === 1 ? '/denah/lantai-1.svg?rev=11' : floorplanFloor === 2 ? '/denah/lantai-2.svg?rev=12' : '/denah/lantai-3.svg?rev=11'} alt={`Denah lantai ${floorplanFloor} SMP Habibi Bina Cendikia`} fill sizes="(max-width: 800px) 100vw, 520px" unoptimized />
              {floorplanAreas.map((area) => area.room && <button key={area.key} type="button" className={`floorplan-area floorplan-area-${area.key}${area.room.id === activeRoom?.id ? ' floorplan-area-selected' : ''}`} style={area.style} disabled={!canRequest} aria-pressed={area.room.id === activeRoom?.id} onClick={() => onRoomChange(area.room!.id)} aria-label={`${area.room.name}${area.room.id === activeRoom?.id ? ', ruangan terpilih' : ', pilih ruangan'}`}><span>{area.room.name}</span></button>)}
            </div>
            {unmappedFloorplanRooms.length > 0 && <div className="floorplan-unmapped">
              <span>Ruangan lain di lantai {floorplanFloor}</span>
              <div>{unmappedFloorplanRooms.map((room) => <button key={room.id} type="button" className={room.id === activeRoom?.id ? 'floorplan-unmapped-active' : ''} disabled={!canRequest} aria-pressed={room.id === activeRoom?.id} onClick={() => onRoomChange(room.id)}>{room.name}</button>)}</div>
              <small>Posisi ruang baru belum ditandai pada denah.</small>
            </div>}
            {canRequest && <p className="floorplan-help">Pilih ruang pada denah atau daftar untuk mengganti ruangan booking.</p>}
          </section>}
          <div className="schedule-legend"><span><i className="legend-free" />Waktu kosong</span><span><i className="legend-busy" />Menunggu konfirmasi</span><span><i className="legend-approved" />Booking dikonfirmasi</span></div>
          {!dateIsValid(bookingDate) && <div className="inline-warning">Pilih tanggal booking yang valid.</div>}
          {selectedTimePassed && <div className="inline-warning">Jam mulai yang dipilih sudah lewat. Pilih jam berikutnya untuk hari ini atau pilih tanggal lain.</div>}
          {manualOccupancyConflict && activeRoom?.occupiedUntil && <div className="inline-warning">Waktu pilihan bertabrakan dengan pemakaian ruangan sampai {formatLocalDateTime(activeRoom.occupiedUntil)}.</div>}
          {bookingConflict && <div className="inline-warning">Waktu pilihan bertabrakan dengan booking {bookingConflict.start} sampai {bookingConflict.end}.</div>}
          {/* Antrean menjelaskan siapa yang sedang memakai ruangan dan urutan booking disetujui. */}
          <div className="schedule-queue" aria-live="polite">
            {manualOccupancyTouchesDate && activeRoom?.occupiedFrom && activeRoom.occupiedUntil && <p><strong>Pemakaian yang dicatat Admin: {formatLocalDateTime(activeRoom.occupiedFrom)} sampai {formatLocalDateTime(activeRoom.occupiedUntil)}.</strong></p>}
            {manualOccupancyActive && activeRoom?.occupiedUntil && <p><strong>Ruangan sedang terpakai sampai {formatLocalDateTime(activeRoom.occupiedUntil)}.</strong></p>}
            {visibleReservationQueue.length > 0
              ? visibleReservationQueue.map((booking) => {
                const isInUse = booking.status === 'disetujui' && booking.date === today &&
                  new Date(`${booking.date}T${booking.start}:00`).getTime() <= now &&
                  new Date(`${booking.date}T${booking.end}:00`).getTime() > now
                const approvedIndex = reservationQueue
                  .filter((item) => item.status === 'disetujui')
                  .findIndex((item) => item.id === booking.id)
                const label = booking.status === 'diajukan_sarpras'
                  ? 'Menunggu Sarpras'
                  : booking.status === 'menunggu_kepsek'
                    ? 'Menunggu Kepala Sekolah'
                    : isInUse ? 'Sedang digunakan'
                      : approvedIndex === 0 ? 'Jadwal disetujui'
                        : `Antrean disetujui, urutan ${approvedIndex + 1}`
                return <p key={booking.id}><strong>{label}:</strong> {booking.start}–{booking.end} · {booking.requestedCapacity} orang</p>
              })
              : <p>Belum ada booking terjadwal pada tanggal ini.</p>}
          </div>
          {/* Slot adalah interval tampilan 30 menit; input formulir tetap mendukung presisi per menit. */}
          <div className="slot-grid">
            {slotRows.map((slot) => {
              const slotPassed = now > 0 && bookingDate === today &&
                new Date(`${bookingDate}T${slot.end}:00`).getTime() <= now
              const selected = Boolean(selectedSlotRange && slot.start >= selectedSlotRange.start && slot.end <= selectedSlotRange.end)
              const slotStateClass = slotPassed ? 'slot-past' : slot.manualOccupancy ? 'slot-busy' : slot.approvedBooking ? 'slot-approved' : slot.blocked ? 'slot-busy' : 'slot-free'
              return <button type="button" className={`slot ${slotStateClass}${selected ? ' slot-selected' : ''}`} key={slot.start}
                disabled={!canRequest || slotPassed || slot.blocked}
                aria-pressed={selected}
                onClick={() => selectScheduleSlot(slot)}>
                <span>{slot.start}–{slot.end}</span>
                <small>{slotPassed ? 'Waktu sudah lewat' : slot.manualOccupancy ? 'Pemakaian ruangan' : slot.approvedBooking ? 'Booking dikonfirmasi' : slot.blocked ? 'Menunggu konfirmasi' : selected ? 'Dipilih' : 'Waktu kosong'}</small>
              </button>
            })}
          </div>
          {slotSelectionError && <p className="inline-warning" role="alert">{slotSelectionError}</p>}
          <div className="schedule-footnote">Pilih satu slot kosong sebagai awal, lalu slot kosong lain sebagai batas akhir. Semua slot kosong di antaranya ikut masuk ke rentang booking.</div>
        </section>
      </div>

      {/* Riwayat menyediakan ekspor, arsip, dokumen, pembatalan, dan tindakan sesuai peran. */}
      <section className="panel booking-history-panel">
        <div className="panel-heading"><div><h3>{canRequest ? 'Pengajuan saya' : showArchivedHistory ? 'Arsip booking' : 'Daftar pengajuan booking'}</h3><p>Status rekomendasi, persetujuan, dan dokumen booking</p></div><div className="booking-history-actions">{!canRequest && !showArchivedHistory && archivableBookings.length > 0 && <><label className="booking-select-control"><input type="checkbox" checked={allArchivableBookingsOnPageSelected} onChange={toggleAllArchivableBookingsOnPage} aria-label="Pilih semua booking yang dapat diarsipkan pada halaman ini" /><span>Pilih halaman</span></label><button className="button button-quiet" type="button" onClick={() => { void archiveSelectedBookings() }} disabled={!visibleSelectedArchiveBookingIds.length}>Arsipkan terpilih{visibleSelectedArchiveBookingIds.length ? ` (${visibleSelectedArchiveBookingIds.length})` : ''}</button></>}{!canRequest && <button className="button button-quiet" type="button" onClick={() => { setShowArchivedHistory((value) => !value); setSelectedBookingIds([]); setSelectedArchiveBookingIds([]); setBookingListPage(1) }}>{showArchivedHistory ? 'Lihat riwayat aktif' : 'Lihat arsip'}</button>}<ReportExportActions title="Booking ruangan" filename={`booking-ruangan-${today}.xlsx`} columns={exportColumns} rows={exportRows} />{isAdmin && showArchivedHistory && userBookings.length > 0 && <button className="button button-danger" onClick={deleteSelectedBookings} disabled={visibleSelectedBookingIds.length === 0 || deletingBookings}><Trash2 size={15} />{deletingBookings ? 'Menghapus…' : `Hapus terpilih${visibleSelectedBookingIds.length > 0 ? ` (${visibleSelectedBookingIds.length})` : ''}`}</button>}</div></div>
        {userBookings.length === 0 ? (
          <EmptyState icon={CalendarDays} title="Belum ada pengajuan booking" description="Permintaan booking akan muncul setelah diajukan." />
        ) : (
          <div className="table-wrap"><table><thead><tr><th>Ruangan</th><th>Pengaju</th><th>Tanggal</th><th>Waktu</th><th>Keperluan</th><th>Status</th>{!canRequest && !showArchivedHistory && <th scope="col">Pilih</th>}{isAdmin && showArchivedHistory && <th><label className="booking-select-control"><input type="checkbox" checked={allBookingsSelected} onChange={toggleAllBookingSelection} aria-label="Pilih semua booking arsip" /><span>Pilih</span></label></th>}<th>PDF</th>{canRequest && <><th>Revisi</th><th>Aksi</th></>}{!canRequest && (role === 'sarpras' || isAdmin) && <th>Kelola</th>}</tr></thead>
            <tbody>{pagedUserBookings.map((booking) => {
              const room = rooms.find((item) => item.id === booking.roomId)
              const roomExists = Boolean(room)
              return <tr key={booking.id}>
                {!canRequest && !showArchivedHistory && <td className="booking-select-cell">{archivableBookingsOnPage.some((row) => row.id === booking.id) && <input type="checkbox" checked={visibleSelectedArchiveBookingIds.includes(booking.id)} onChange={() => setSelectedArchiveBookingIds((current) => current.includes(booking.id) ? current.filter((id) => id !== booking.id) : [...current, booking.id])} aria-label={`Pilih booking ${booking.requester}, ${formatDate(booking.date)} pukul ${booking.start} untuk diarsipkan`} />}</td>}
                <td><strong>{room?.name ?? booking.roomNameSnapshot ?? 'Ruangan sudah dihapus'}</strong><small>{room?.location ?? (booking.roomNameSnapshot ? 'Riwayat ruangan yang sudah dihapus' : '')}</small></td>
                <td>{booking.requester}</td>
                <td>{formatDate(booking.date)}</td>
                <td>{booking.start}–{booking.end}</td>
                <td>{booking.purpose}<small>{booking.requestedCapacity} orang · {booking.letterName ?? 'Surat belum dilampirkan'}</small></td>
                <td><span className={statusClass(booking.status)}>{booking.isArchived ? 'Diarsipkan' : bookingLabels[booking.status]}</span>{booking.archiveReason && <small>Alasan arsip: {booking.archiveReason}</small>}{booking.status === 'menunggu_kepsek' && <small className="recommendation-status">Direkomendasikan Sarana Prasarana</small>}{booking.status === 'ditolak' && booking.rejectionNote && <small className="rejection-note">Ditolak pada tahap {booking.rejectionStage ? bookingLabels[booking.rejectionStage] : 'persetujuan Kepala Sekolah'}: {booking.rejectionNote}</small>}</td>
                {isAdmin && showArchivedHistory && <td className="booking-select-cell"><label><input type="checkbox" checked={selectedBookingIds.includes(booking.id)} onChange={() => toggleBookingSelection(booking.id)} aria-label={`Pilih booking arsip ${booking.requester}, ${formatDate(booking.date)} pukul ${booking.start}`} /></label></td>}
                <td><div className="pdf-actions">{booking.letterId && <button className="table-action" onClick={() => onReadLetter(booking)}>Surat PDF</button>}{booking.sarprasReportPath && <button className="table-action" onClick={() => onReadReport(booking.sarprasReportPath ?? null, `Laporan Sarpras ${room?.name ?? 'booking'}.pdf`)}>Laporan Sarpras</button>}{!booking.letterId && !booking.sarprasReportPath && <span>Belum ada</span>}</div></td>
                {canRequest && <td><GuruRevisiLaporan createdAt={booking.createdAt} declinedAt={booking.revisionDeclinedAt} eligible={booking.status === 'ditolak' && roomExists} blockedReason={!roomExists ? 'Ruangan sudah dihapus, revisi tidak tersedia.' : undefined} onRevise={() => onStartRevision(booking)} onDecline={() => onDeclineRevision(booking)} /></td>}
                {canRequest && <td>{['diajukan_sarpras', 'menunggu_kepsek'].includes(booking.status) && <button className="table-action table-action-danger" onClick={() => onCancel(booking.id)}>Batalkan</button>}</td>}
                {!canRequest && (role === 'sarpras' || isAdmin) && <td>{!showArchivedHistory && ['disetujui', 'ditolak', 'dibatalkan'].includes(booking.status) && <button className="table-action" type="button" onClick={() => { void onArchiveHistory('booking', booking.id, true) }}>Arsipkan</button>}{role === 'sarpras' && showArchivedHistory && <button className="table-action" type="button" onClick={() => { void onArchiveHistory('booking', booking.id, false) }}>Pulihkan</button>}{isAdmin && showArchivedHistory && <button className="table-action table-action-danger" type="button" onClick={() => { void onDeleteBookings([booking.id]) }}>Hapus permanen</button>}</td>}
              </tr>
            })}</tbody>
          </table></div>
        )}
        {userBookings.length > 0 && <KontrolPaginasi totalItems={userBookings.length} currentPage={activeBookingListPage} pageSize={bookingListPageSize} onPageChange={setBookingListPage} label="Halaman daftar pengajuan booking" />}
      </section>

      {/* Ringkasan terakhir menampilkan status setiap ruangan, termasuk okupansi yang sedang berjalan. */}
      <section className="room-reference-row" aria-label="Informasi data ruangan">
        {displayRooms.map((room) => {
          const currentUse = currentRoomUse(room, bookings, now)
          return <div className="room-reference" key={room.id}><span className="room-ref-icon"><Building2 size={16} /></span><div><strong>{room.name}</strong><small>{room.code} · {room.capacity} orang</small></div><span className={currentUse ? 'room-status room-status-pending' : room.status === 'tersedia' ? 'room-status room-status-open' : 'room-status room-status-pending'}>{currentUse?.label ?? (room.status === 'tersedia' ? 'Tersedia' : 'Tentatif')}</span></div>
        })}
        <p className="source-note">Status awal mengikuti file data prasarana sekolah. Ruang berstatus Terpakai tidak ditawarkan untuk booking.</p>
      </section>
    </div>
  )
}