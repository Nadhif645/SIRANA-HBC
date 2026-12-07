// Mengelola nilai formulir pengajuan peminjaman ruangan.
import { useState } from 'react'
import { todayLocal } from '@/app/features/shared/format-tanggal-dan-waktu'

export function useRoomBookingFormState() {
  // Nilai awal menyediakan tanggal hari ini dan rentang waktu satu jam untuk formulir booking.
  const [bookingDate, setBookingDate] = useState(() => todayLocal())
  const [bookingRoom, setBookingRoom] = useState('')
  const [bookingStart, setBookingStart] = useState('09:00')
  const [bookingEnd, setBookingEnd] = useState('10:00')
  const [bookingCapacity, setBookingCapacity] = useState('1')
  const [bookingLetter, setBookingLetter] = useState<File | null>(null)
  const [bookingSubmitting, setBookingSubmitting] = useState(false)

  return {
    bookingDate,
    setBookingDate,
    bookingRoom,
    setBookingRoom,
    bookingStart,
    setBookingStart,
    bookingEnd,
    setBookingEnd,
    bookingCapacity,
    setBookingCapacity,
    bookingLetter,
    setBookingLetter,
    bookingSubmitting,
    setBookingSubmitting,
  }
}
