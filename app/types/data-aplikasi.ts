// Menggabungkan entitas inti yang dipakai halaman utama setelah data dimuat.
import type { Role, ManagedAccount } from '@/app/types/data-akun-pengelola'
import type { Room } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { Ticket } from '@/app/types/data-laporan-kerusakan'
import type { Booking } from '@/app/types/data-booking-ruangan'

// Kumpulan data utama halaman yang dipetakan dari profil, ruangan, tiket, booking, dan akun.
export interface PrototypeData {
  role: Role
  rooms: Room[]
  tickets: Ticket[]
  bookings: Booking[]
  accounts: ManagedAccount[]
}
