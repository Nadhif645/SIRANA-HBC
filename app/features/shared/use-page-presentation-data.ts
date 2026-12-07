// Menurunkan judul, navigasi, daftar ruangan, dan penanda notifikasi untuk halaman.
import { navigationItemsForRole, navigationItemForView, reviewNavigationLabel } from '@/app/features/shared/konfigurasi-navigasi-aplikasi'
import type { Role } from '@/app/types/data-akun-pengelola'
import type { PrototypeData } from '@/app/types/data-aplikasi'
import type { SidebarView } from '@/app/components/navigasi-samping'

export function usePagePresentationData({
  data,
  view,
  bookingRoom,
  notice,
}: {
  data: PrototypeData
  view: SidebarView
  bookingRoom: string
  notice: string
}) {
  // Turunkan label, menu yang diizinkan untuk ditampilkan, ruangan aktif, dan tipe notifikasi.
  const role: Role = data.role
  const noticeIsError = /gagal|tidak dapat|belum dapat|tidak bisa|sudah dipakai|terpakai|terisi|berbenturan|tidak disimpan|tidak ditemukan|akses ditolak|hanya admin|harus|wajib|lengkapi|\bpilih\b|\bisi\b|masukkan|lampirkan|melebihi|bertabrakan|tidak valid|bukan .*valid|maksimal|tidak tersedia|belum berhasil|tidak terhapus/i.test(notice)
  const reviewLabel = reviewNavigationLabel(role)
  const navItems = navigationItemsForRole(role, reviewLabel)
  const currentView = navigationItemForView(view)
  const activeRoom = data.rooms.find((room) => room.id === bookingRoom)
  const bookableRooms = data.rooms.filter((room) => !room.isArchived && room.status === 'tersedia')
  const currentTickets = data.tickets
  const currentBookings = data.bookings
  const heading = view === 'reviews' ? reviewLabel : currentView?.label ?? 'Ringkasan'
  const isReviewer = role === 'sarpras' || role === 'kepsek'

  return { role, noticeIsError, navItems, currentView, activeRoom, bookableRooms, currentTickets, currentBookings, heading, isReviewer }
}
