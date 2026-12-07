// Menyediakan aturan validasi waktu, benturan jadwal, dan status booking aktif.
import type { Room } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { Booking, BookingStatus } from '@/app/types/data-booking-ruangan'

export const ACTIVE_BOOKING_STATUSES = new Set<BookingStatus>(['diajukan_sarpras', 'menunggu_kepsek', 'disetujui'])
export const SCHOOL_START_MINUTE = 7 * 60
export const SCHOOL_END_MINUTE = 16 * 60
export const SCHEDULE_STEP_MINUTES = 30

export interface BookingSlotRow {
  start: string
  end: string
  blocked: boolean
  manualOccupancy: boolean
  approvedBooking: boolean
}

// Membandingkan booking dengan rentang pemakaian manual yang tersimpan pada ruangan.
export function roomOccupancyOverlaps(room: Room, date: string, start: string, end: string) {
  if (!room.occupiedFrom || !room.occupiedUntil) return false
  const busyStart = new Date(room.occupiedFrom).getTime()
  const busyEnd = new Date(room.occupiedUntil).getTime()
  const requestedStart = new Date(`${date}T${start}:00`).getTime()
  const requestedEnd = new Date(`${date}T${end}:00`).getTime()
  return requestedStart < busyEnd && requestedEnd > busyStart
}

export function timeToMinutes(value: string) {
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

// Dua rentang bertabrakan hanya bila masing-masing mulai sebelum rentang lain berakhir.
export function overlaps(startA: string, endA: string, startB: string, endB: string) {
  return timeToMinutes(startA) < timeToMinutes(endB) && timeToMinutes(endA) > timeToMinutes(startB)
}

// Cari booking pada ruangan/tanggal sama yang statusnya masih menahan jadwal.
export function findBookingConflict(bookings: Booking[], roomId: string, date: string, start: string, end: string) {
  return bookings.find((booking) =>
    booking.roomId === roomId && booking.date === date &&
    ACTIVE_BOOKING_STATUSES.has(booking.status) && overlaps(start, end, booking.start, booking.end),
  )
}

// Buat interval 30 menit untuk visualisasi; pengguna tetap dapat memilih waktu mulai/akhir per menit.
export function buildBookingSlotRows(bookings: Booking[], rooms: Room[], roomId: string, date: string): BookingSlotRow[] {
  const rows: BookingSlotRow[] = []
  const activeBookings = bookings.filter((booking) =>
    booking.roomId === roomId && booking.date === date && ACTIVE_BOOKING_STATUSES.has(booking.status),
  )
  const selectedRoom = rooms.find((room) => room.id === roomId)

  for (let minute = SCHOOL_START_MINUTE; minute < SCHOOL_END_MINUTE; minute += SCHEDULE_STEP_MINUTES) {
    const endMinute = Math.min(minute + SCHEDULE_STEP_MINUTES, SCHOOL_END_MINUTE)
    const start = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
    const end = `${String(Math.floor(endMinute / 60)).padStart(2, '0')}:${String(endMinute % 60).padStart(2, '0')}`
    const manualOccupancy = selectedRoom ? roomOccupancyOverlaps(selectedRoom, date, start, end) : false
    const booked = activeBookings.some((booking) => overlaps(start, end, booking.start, booking.end))
    const approvedBooking = activeBookings.some((booking) => booking.status === 'disetujui' && overlaps(start, end, booking.start, booking.end))
    rows.push({ start, end, blocked: manualOccupancy || booked, manualOccupancy, approvedBooking })
  }
  return rows
}

// Validasi tanggal pada tengah hari lokal agar pergantian zona waktu tidak menggeser tanggal.
export function dateIsValid(value: string) {
  return Boolean(value) && !Number.isNaN(new Date(`${value}T12:00:00`).getTime())
}
