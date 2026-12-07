// Menentukan status pemakaian ruangan dari okupansi manual dan booking aktif.
import type { Room } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { Booking } from '@/app/types/data-booking-ruangan'
import { ACTIVE_BOOKING_STATUSES } from '@/app/features/booking/utilitas-jadwal-booking'
import { formatLocalDateTime, formatTime, todayLocal } from '@/app/features/shared/format-tanggal-dan-waktu'

// Mengutamakan okupansi manual, lalu mencari booking hari ini yang sedang berlangsung.
export function currentRoomUse(room: Room, bookings: Booking[], now: number) {
  if (room.occupiedFrom && room.occupiedUntil &&
    new Date(room.occupiedFrom).getTime() <= now && new Date(room.occupiedUntil).getTime() > now) {
    const endLabel = room.occupiedFrom.slice(0, 10) === room.occupiedUntil.slice(0, 10)
      ? formatTime(room.occupiedUntil.slice(11, 16))
      : formatLocalDateTime(room.occupiedUntil)
    return {
      endTime: room.occupiedUntil.slice(11, 16),
      label: `Terpakai sampai ${endLabel}`,
      isApproved: true,
    }
  }
  // Booking yang menunggu keputusan tetap ditampilkan sebagai pemakaian yang belum disetujui.
  const today = todayLocal()
  const ongoing = bookings.filter((booking) =>
    booking.roomId === room.id && booking.date === today &&
    ACTIVE_BOOKING_STATUSES.has(booking.status) &&
    new Date(`${booking.date}T${booking.start}:00`).getTime() <= now &&
    new Date(`${booking.date}T${booking.end}:00`).getTime() > now,
  )
  if (ongoing.length === 0) return null
  const approved = ongoing.filter((booking) => booking.status === 'disetujui')
  const relevant = approved.length > 0 ? approved : ongoing
  const endTime = relevant.map((booking) => booking.end).sort().at(-1) ?? ''
  return {
    endTime,
    label: approved.length > 0 ? `Terpakai sampai ${formatTime(endTime)}` : `Menunggu persetujuan sampai ${formatTime(endTime)}`,
    isApproved: approved.length > 0,
  }
}
