// Mengelola status, jadwal pemakaian, serta data dan denah ruangan.
import type { FormEvent } from 'react'
import { supabase } from '@/lib/supabase'
import { formatActionError } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import { formatDate, formatLocalDateTime, toLocalDateTime } from '@/app/features/shared/format-tanggal-dan-waktu'
import { ACTIVE_BOOKING_STATUSES } from '@/app/features/booking/utilitas-jadwal-booking'
import { roomFloorplanFloor, roomFloorplanPosition, roomLocationForFloor } from '@/app/features/shared/utilitas-denah-ruangan'
import type { Booking } from '@/app/types/data-booking-ruangan'
import type { Room, RoomStatus } from '@/app/types/tipe-data-inventaris-dan-alur'

type UpdateRoomFields = Partial<Pick<Room, 'status' | 'occupiedFrom' | 'occupiedUntil' | 'name' | 'code' | 'location' | 'capacity' | 'floorplanFloor' | 'floorplanPosition' | 'facilities'>>

export function useRoomDataActions({
  rooms,
  bookings,
  announce,
  updateRoomState,
  addRoomState,
}: {
  rooms: Room[]
  bookings: Booking[]
  announce: (message: string) => void
  updateRoomState: (roomId: string, fields: UpdateRoomFields) => void
  addRoomState: (room: Room) => void
}) {
  // Status tersedia/tentatif ditulis ke Supabase sebelum daftar ruangan lokal diperbarui.
  async function toggleRoom(roomId: string) {
    if (!supabase) return
    const room = rooms.find((item) => item.id === roomId)
    if (!room) return
    const status: RoomStatus = room.status === 'tersedia' ? 'tentatif' : 'tersedia'
    const { error } = await supabase.from('rooms').update({ status, updated_at: new Date().toISOString() }).eq('id', roomId)
    if (error) {
      announce(formatActionError(error, 'Status ruangan gagal disimpan. Coba lagi.'))
      return
    }
    updateRoomState(roomId, { status })
    announce('Status ruangan berhasil diperbarui.')
  }

  // Pemakaian manual harus berakhir di masa depan dan tidak boleh menimpa booking aktif.
  async function setRoomOccupancy(roomId: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const occupiedUntil = String(form.get('occupiedUntil') ?? '').trim()
    if (!occupiedUntil) {
      announce('Pilih tanggal dan jam selesai pemakaian.')
      return
    }
    const until = new Date(occupiedUntil)
    if (Number.isNaN(until.getTime()) || until.getTime() <= Date.now()) {
      announce('Waktu selesai pemakaian harus setelah waktu sekarang.')
      return
    }
    const occupiedFrom = toLocalDateTime(new Date())
    const occupiedFromTime = new Date(occupiedFrom).getTime()
    // Periksa overlap interval aktif sebelum menyimpan pemakaian manual ke ruangan.
    const conflictingBooking = bookings.find((booking) =>
      booking.roomId === roomId && ACTIVE_BOOKING_STATUSES.has(booking.status) &&
      new Date(`${booking.date}T${booking.start}:00`).getTime() < until.getTime() &&
      new Date(`${booking.date}T${booking.end}:00`).getTime() > occupiedFromTime,
    )
    if (conflictingBooking) {
      announce(`Tidak dapat menyimpan. Jadwal bertabrakan dengan booking ${formatDate(conflictingBooking.date)} pukul ${conflictingBooking.start} sampai ${conflictingBooking.end}.`)
      return
    }
    if (!supabase) return
    const { error } = await supabase.from('rooms').update({ occupied_from: occupiedFrom, occupied_until: occupiedUntil, updated_at: new Date().toISOString() }).eq('id', roomId)
    if (error) {
      announce(formatActionError(error, 'Waktu pemakaian gagal disimpan. Coba lagi.'))
      return
    }
    updateRoomState(roomId, { occupiedFrom, occupiedUntil })
    announce(`Waktu pemakaian sampai ${formatLocalDateTime(occupiedUntil)} berhasil disimpan.`)
  }

  async function clearRoomOccupancy(roomId: string) {
    if (!supabase) return
    const { error } = await supabase.from('rooms').update({ occupied_from: null, occupied_until: null, updated_at: new Date().toISOString() }).eq('id', roomId)
    if (error) {
      announce(formatActionError(error, 'Jadwal pemakaian gagal dihapus. Coba lagi.'))
      return
    }
    updateRoomState(roomId, { occupiedFrom: null, occupiedUntil: null })
    announce('Jadwal pemakaian ruangan berhasil dihapus.')
  }

  // Validasi perubahan mencakup bidang ruangan, posisi denah, dan kapasitas booking berjalan.
  async function updateRoom(roomId: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const code = String(form.get('code') ?? '').trim()
    const locationInput = String(form.get('location') ?? '').trim()
    const floor = Number(form.get('floor'))
    const position = Number(form.get('position'))
    const location = [1, 2, 3].includes(floor) ? roomLocationForFloor(locationInput, floor as 1 | 2 | 3) : ''
    const capacity = Number(form.get('capacity'))
    const facilities = String(form.get('facilities') ?? '').trim()
    if (!name || !code || !locationInput || !location || ![1, 2, 3].includes(position) || !Number.isInteger(capacity) || capacity < 1) {
      announce('Isi nama, kode, lokasi, lantai, posisi denah, dan kapasitas ruangan yang valid.')
      return false
    }
    // Ruangan yang sedang diedit dikecualikan saat memeriksa batas tiga posisi per lantai.
    const roomsOnTargetFloor = rooms.filter((room) => room.id !== roomId && roomFloorplanFloor(room.name, room.location, room.floorplanFloor) === floor)
    if (roomsOnTargetFloor.length >= 3) {
      announce(`Lantai ${floor} sudah memiliki maksimal 3 ruangan.`)
      return false
    }
    if (roomsOnTargetFloor.some((room) => roomFloorplanPosition(room.name, room.floorplanPosition) === position)) {
      announce(`Posisi ${position} di lantai ${floor} sudah dipakai ruangan lain.`)
      return false
    }
    const conflictingBooking = bookings.find((booking) =>
      booking.roomId === roomId && ACTIVE_BOOKING_STATUSES.has(booking.status) &&
      booking.requestedCapacity > capacity && new Date(`${booking.date}T${booking.end}:00`).getTime() > Date.now(),
    )
    if (conflictingBooking) {
      announce(`Kapasitas tidak dapat dikurangi. Booking ${formatDate(conflictingBooking.date)} masih membutuhkan ${conflictingBooking.requestedCapacity} orang.`)
      return false
    }
    if (!supabase) return false
    const { data: saved, error } = await supabase.from('rooms').update({
      name, code, location, floorplan_floor: floor, floorplan_position: position,
      capacity, facilities: facilities || null, updated_at: new Date().toISOString(),
    }).eq('id', roomId).select('*').single()
    if (error) {
      announce(error.code === '23505'
        ? 'Kode ruangan atau posisi denah sudah dipakai. Pilih kode dan posisi yang berbeda.'
        : formatActionError(error, 'Perubahan data ruangan gagal disimpan. Periksa kembali data lalu coba lagi.'))
      return false
    }
    updateRoomState(roomId, {
      name: saved.name, code: saved.code, location: saved.location, capacity: saved.capacity,
      floorplanFloor: saved.floorplan_floor as 1 | 2 | 3, floorplanPosition: saved.floorplan_position as 1 | 2 | 3,
      facilities: saved.facilities ?? 'Belum dicantumkan.',
    })
    announce(`Data ruangan ${saved.name} berhasil diperbarui.`)
    return true
  }

  // Ruangan baru memakai validasi lokasi dan kapasitas yang sama, lalu memulai status tentatif.
  async function addRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const name = String(form.get('name') ?? '').trim()
    const code = String(form.get('code') ?? '').trim()
    const locationInput = String(form.get('location') ?? '').trim()
    const floor = Number(form.get('floor'))
    const position = Number(form.get('position'))
    const location = [1, 2, 3].includes(floor) ? roomLocationForFloor(locationInput, floor as 1 | 2 | 3) : ''
    const capacity = Number(form.get('capacity'))
    const facilities = String(form.get('facilities') ?? '').trim()
    if (!name || !code || !locationInput || !location || ![1, 2, 3].includes(position) || !Number.isInteger(capacity) || capacity < 1) {
      announce('Lengkapi nama, kode, lokasi, lantai, posisi denah, dan kapasitas ruangan yang valid.')
      return
    }
    // Cegah posisi denah yang sama dipakai oleh ruangan lain pada lantai yang dipilih.
    const roomsOnTargetFloor = rooms.filter((room) => roomFloorplanFloor(room.name, room.location, room.floorplanFloor) === floor)
    if (roomsOnTargetFloor.length >= 3) {
      announce(`Lantai ${floor} sudah memiliki maksimal 3 ruangan.`)
      return
    }
    if (roomsOnTargetFloor.some((room) => roomFloorplanPosition(room.name, room.floorplanPosition) === position)) {
      announce(`Posisi ${position} di lantai ${floor} sudah dipakai ruangan lain.`)
      return
    }
    if (!supabase) return
    const { data: saved, error } = await supabase.from('rooms').insert({ code, name, location, floorplan_floor: floor, floorplan_position: position, capacity, status: 'tentatif', facilities: facilities || null }).select('*').single()
    if (error) {
      announce(error.code === '23505'
        ? 'Kode ruangan atau posisi denah sudah dipakai. Pilih kode dan posisi yang berbeda.'
        : formatActionError(error, 'Ruangan gagal ditambahkan. Periksa kembali data lalu coba lagi.'))
      return
    }
    const room: Room = {
      id: saved.id, code: saved.code, name: saved.name, location: saved.location, capacity: saved.capacity,
      floorplanFloor: saved.floorplan_floor as 1 | 2 | 3, floorplanPosition: saved.floorplan_position as 1 | 2 | 3,
      status: 'tentatif', isArchived: false, occupiedFrom: saved.occupied_from, occupiedUntil: saved.occupied_until, facilities: saved.facilities ?? 'Belum dicantumkan.',
    }
    addRoomState(room)
    formElement.reset()
    announce('Ruangan berhasil ditambahkan dengan status tentatif.')
  }

  return { toggleRoom, setRoomOccupancy, clearRoomOccupancy, updateRoom, addRoom }
}
