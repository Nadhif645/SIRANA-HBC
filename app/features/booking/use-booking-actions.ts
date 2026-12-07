// Menangani pengajuan booking, validasi surat, dan perubahan status booking.
import type { ChangeEvent, Dispatch, FormEvent, SetStateAction } from 'react'
import { supabase } from '@/lib/supabase'
import { useAppDialogs } from '@/app/dialog-provider'
import { ACTIVE_BOOKING_STATUSES, dateIsValid, findBookingConflict, roomOccupancyOverlaps, SCHOOL_END_MINUTE, SCHOOL_START_MINUTE, timeToMinutes } from '@/app/features/booking/utilitas-jadwal-booking'
import { formatActionError } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import { formatDate, formatLocalDateTime, todayLocal } from '@/app/features/shared/format-tanggal-dan-waktu'
import { newId } from '@/app/features/shared/generator-id-unik'
import type { PrototypeData } from '@/app/types/data-aplikasi'
import type { Booking, BookingStatus } from '@/app/types/data-booking-ruangan'
import type { Room } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { Role } from '@/app/types/data-akun-pengelola'


type BookingProfile = { id: string; fullName: string; role: Role } | null
type AuthUser = { id: string; email: string } | null

export function useBookingActions({
  data,
  profile,
  authUser,
  bookingDate,
  bookingRoom,
  bookingStart,
  bookingEnd,
  bookingCapacity,
  bookingLetter,
  bookingLabels,
  setData,
  setBookingLetter,
  setBookingSubmitting,
  setBookingStart,
  setBookingEnd,
  setBookingCapacity,
  announce,
}: {
  data: PrototypeData
  profile: BookingProfile
  authUser: AuthUser
  bookingDate: string
  bookingRoom: string
  bookingStart: string
  bookingEnd: string
  bookingCapacity: string
  bookingLetter: File | null
  bookingLabels: Record<BookingStatus, string>
  setData: Dispatch<SetStateAction<PrototypeData>>
  setBookingLetter: Dispatch<SetStateAction<File | null>>
  setBookingSubmitting: Dispatch<SetStateAction<boolean>>
  setBookingStart: Dispatch<SetStateAction<string>>
  setBookingEnd: Dispatch<SetStateAction<string>>
  setBookingCapacity: Dispatch<SetStateAction<string>>
  announce: (message: string) => void
}) {
  const dialogs = useAppDialogs()

  // Validasi form dan ketersediaan dijalankan sebelum file atau baris booking dikirim.
  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const purpose = String(form.get('purpose') ?? '').trim()
    const start = String(form.get('start') ?? '')
    const end = String(form.get('end') ?? '')
    const requestedCapacity = Number(form.get('requestedCapacity'))
    const room = data.rooms.find((item) => item.id === bookingRoom)

    if (!room || room.status !== 'tersedia') {
      announce('Pilih ruangan yang statusnya sudah dikonfirmasi Admin.')
      return
    }
    if (!bookingDate || !dateIsValid(bookingDate)) {
      announce('Pilih tanggal booking yang valid.')
      return
    }
    if (!start || !end || timeToMinutes(start) < SCHOOL_START_MINUTE || timeToMinutes(end) > SCHOOL_END_MINUTE || timeToMinutes(start) >= timeToMinutes(end)) {
      announce('Pilih waktu yang benar di antara pukul 07.00 sampai 16.00.')
      return
    }
    if (bookingDate === todayLocal() && new Date(`${bookingDate}T${start}:00`).getTime() <= Date.now()) {
      announce('Pilih waktu yang belum lewat untuk hari ini.')
      return
    }
    if (!purpose) {
      announce('Isi keperluan penggunaan ruangan.')
      return
    }
    if (!Number.isInteger(requestedCapacity) || requestedCapacity < 1 || requestedCapacity > room.capacity) {
      announce(`Masukkan kapasitas antara 1 sampai ${room.capacity} orang.`)
      return
    }
    if (roomOccupancyOverlaps(room, bookingDate, start, end)) {
      announce(`Ruangan terpakai sampai ${formatLocalDateTime(room.occupiedUntil ?? '')}. Pilih jadwal setelah waktu tersebut.`)
      return
    }
    const conflictingBooking = findBookingConflict(data.bookings, bookingRoom, bookingDate, start, end)
    if (conflictingBooking) {
      announce(`Jadwal bertabrakan dengan booking ${conflictingBooking.start} sampai ${conflictingBooking.end}. Pilih waktu lain.`)
      return
    }
    if (!bookingLetter) {
      announce('Lampirkan surat pengajuan dalam format PDF.')
      return
    }

    // Unggah surat lebih dulu; bila insert booking gagal, file yang belum terpakai dihapus kembali.
    if (!supabase || !authUser || !profile) return
    const bookingId = newId()
    const safeFileName = bookingLetter.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const letterPath = `${authUser.id}/${bookingId}__${safeFileName}`
    setBookingSubmitting(true)
    const upload = await supabase.storage.from('booking-letters').upload(letterPath, bookingLetter, {
      contentType: 'application/pdf', upsert: false,
    })
    if (upload.error) {
      setBookingSubmitting(false)
      announce(formatActionError(upload.error, 'Surat PDF gagal diunggah. Coba pilih file lagi atau hubungi Admin jika masalah berlanjut.'))
      return
    }
    const { data: saved, error } = await supabase.from('room_bookings').insert({
      id: bookingId, room_id: bookingRoom, requested_by: authUser.id, booking_date: bookingDate,
      start_time: start, end_time: end, requested_capacity: requestedCapacity, purpose, letter_path: letterPath,
    }).select('*').single()
    if (error) {
      await supabase.storage.from('booking-letters').remove([letterPath])
      setBookingSubmitting(false)
      const scheduleConflict = /bertabrakan|overlap|jadwal.*aktif|waktu.*ruangan/i.test(error.message)
      announce(scheduleConflict
        ? 'Slot ruangan baru saja terisi atau berbenturan dengan pemakaian lain. Booking tidak disimpan. Pilih waktu kosong, lalu ajukan ulang.'
        : formatActionError(error, 'Pengajuan booking gagal disimpan. Periksa isian lalu coba lagi.'))
      return
    }
    setBookingSubmitting(false)
    // Konversi baris database ke bentuk yang dipakai UI sebelum memperbarui daftar lokal.
    const booking: Booking = {
      id: saved.id, roomId: saved.room_id, date: saved.booking_date,
      start: String(saved.start_time).slice(0, 5), end: String(saved.end_time).slice(0, 5),
      requestedCapacity: saved.requested_capacity, purpose: saved.purpose,
      letterId: saved.letter_path, letterName: bookingLetter.name,
      requester: saved.requested_by_name ?? profile.fullName, requesterId: authUser.id,
      createdAt: saved.created_at, status: saved.status as BookingStatus,
      rejectionNote: null, rejectionStage: null, sarprasReport: null, sarprasReportPath: null, revisionDeclinedAt: null,
    }
    setData((previous) => ({ ...previous, bookings: [booking, ...previous.bookings] }))
    formElement.reset()
    setBookingStart('09:00')
    setBookingEnd('10:00')
    setBookingCapacity('1')
    setBookingLetter(null)
    announce('Pengajuan booking dan surat berhasil dikirim ke Sarpras untuk ditinjau.')
  }

  // Simpan keputusan reviewer, catatan penolakan, dan identitas pemberi rekomendasi/persetujuan.
  async function updateBooking(bookingId: string, status: BookingStatus) {
    if (!supabase || !profile) return
    let note: string | null = null
    if (status === 'ditolak') {
      note = (await dialogs.prompt({ title: 'Tolak booking', message: 'Tuliskan alasan penolakan minimal 5 karakter.', inputLabel: 'Alasan penolakan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Penolakan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' }))?.trim() ?? ''
      if (!note || note.length < 5) return
    }
    const currentBooking = data.bookings.find((booking) => booking.id === bookingId)
    if (!currentBooking) return
    const values: Record<string, string | null> = { status, updated_at: new Date().toISOString() }
    if (note) {
      values[profile.role === 'sarpras' ? 'sarpras_note' : 'decision_note'] = note
      values.rejection_stage = currentBooking.status
    }
    if (profile.role === 'sarpras' && status === 'menunggu_kepsek') values.recommended_by = profile.id
    if (profile.role === 'kepsek') values.decided_by = profile.id
    const { data: updated, error } = await supabase.from('room_bookings').update(values).eq('id', bookingId).select('id').maybeSingle()
    if (error || !updated) {
      announce(error ? formatActionError(error, 'Status booking gagal diperbarui. Muat ulang daftar lalu coba lagi.') : 'Booking tidak ditemukan. Muat ulang daftar lalu coba lagi.')
      return
    }
    setData((previous) => ({ ...previous, bookings: previous.bookings.map((booking) => booking.id === bookingId ? {
      ...booking, status, rejectionNote: note ?? booking.rejectionNote,
      rejectionStage: note ? currentBooking.status : booking.rejectionStage,
    } : booking) }))
    announce(`Status booking berhasil diperbarui: ${bookingLabels[status]}.`)
  }

  // Surat booking harus PDF dan dibatasi 8 MB sebelum diserahkan ke proses unggah.
  function handleBookingLetter(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    if (!file) {
      setBookingLetter(null)
      return
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      announce('Surat pengajuan harus berformat PDF.')
      event.target.value = ''
      setBookingLetter(null)
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      announce('Ukuran surat PDF maksimal 8 MB.')
      event.target.value = ''
      setBookingLetter(null)
      return
    }
    setBookingLetter(file)
  }

  return { submitBooking, updateBooking, handleBookingLetter }
}
