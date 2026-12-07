// Menghitung jumlah pengajuan yang perlu ditampilkan pada navigasi dan dashboard.
import { withinRevisionWindow } from '@/app/features/guru/guru-revisi-laporan'
import type { Role } from '@/app/types/data-akun-pengelola'
import type { PrototypeData } from '@/app/types/data-aplikasi'
import type { ItemLoan } from '@/app/types/data-peminjaman-barang'
import type { ProcurementRequest } from '@/app/types/data-pengadaan-dan-riwayat-stok'
import type { InventoryItem } from '@/app/types/tipe-data-inventaris-dan-alur'

const SARPRAS_ACTION_LOAN_STATUSES: ItemLoan['status'][] = ['diajukan', 'verifikasi_sarpras', 'disetujui', 'menunggu_verifikasi_kembali']
const ACTIVE_TICKET_ACTION_STATUSES = ['diajukan', 'verifikasi_sarpras', 'verifikasi_lapangan', 'proses_perbaikan']

export function calculateWorkflowQueueSummary({
  role,
  userId,
  data,
  itemLoans,
  inventoryItems,
  procurementRequests,
}: {
  role: Role
  userId: string | undefined
  data: PrototypeData
  itemLoans: ItemLoan[]
  inventoryItems: InventoryItem[]
  procurementRequests: ProcurementRequest[]
}) {
  // Hitungan umum dipakai sebagai ringkasan; hitungan tindakan berikutnya disaring menurut peran.
  const pendingTicketCount = data.tickets.filter((ticket) => !['selesai', 'ditolak'].includes(ticket.status)).length
  const pendingBookingCount = data.bookings.filter((booking) => ['diajukan_sarpras', 'menunggu_kepsek'].includes(booking.status)).length

  // Guru hanya melihat pinjaman miliknya, sedangkan reviewer melihat tahap yang menjadi tanggung jawabnya.
  const pendingLoanCount = role === 'sarpras'
    ? itemLoans.filter((loan) => SARPRAS_ACTION_LOAN_STATUSES.includes(loan.status)).length
    : role === 'kepsek'
      ? itemLoans.filter((loan) => loan.status === 'menunggu_kepsek').length
      : role === 'guru' ? itemLoans.filter((loan) => loan.requestedBy === userId && (
        loan.status === 'dipinjam'
        || (loan.status === 'ditolak' && !loan.revisionDeclinedAt && withinRevisionWindow(loan.createdAt, loan.revisionDeclinedAt)
          && inventoryItems.some((item) => item.id === loan.itemId)
          && data.rooms.some((room) => room.id === loan.sourceRoomId)
          && data.rooms.some((room) => room.id === loan.destinationRoomId))
      )).length : 0

  // Laporan ditampilkan sebagai tindakan hanya pada tahap yang dapat dikerjakan peran tersebut.
  const ticketActionCount = role === 'sarpras'
    ? data.tickets.filter((ticket) => ACTIVE_TICKET_ACTION_STATUSES.includes(ticket.status)).length
    : role === 'kepsek'
      ? data.tickets.filter((ticket) => ticket.status === 'menunggu_kepsek').length
      : role === 'guru' ? data.tickets.filter((ticket) => ticket.requesterId === userId && ticket.status === 'ditolak'
        && ticket.roomId !== null && !ticket.isArchived && !ticket.revisionDeclinedAt && withinRevisionWindow(ticket.createdAt, ticket.revisionDeclinedAt)).length : 0

  const bookingActionCount = role === 'sarpras'
    ? data.bookings.filter((booking) => booking.status === 'diajukan_sarpras').length
    : role === 'kepsek'
      ? data.bookings.filter((booking) => booking.status === 'menunggu_kepsek').length
      : role === 'guru' ? data.bookings.filter((booking) => booking.requesterId === userId && (
        ['diajukan_sarpras', 'menunggu_kepsek'].includes(booking.status)
        || (booking.status === 'ditolak' && !booking.revisionDeclinedAt && withinRevisionWindow(booking.createdAt, booking.revisionDeclinedAt)
          && data.rooms.some((room) => room.id === booking.roomId))
      )).length : 0

  // Badge tinjauan menggabungkan antrean lintas fitur yang menunggu tindakan reviewer.
  const reviewCount = role === 'sarpras'
    ? ticketActionCount + bookingActionCount + procurementRequests.filter((request) => request.status === 'disetujui' && request.receivedQuantity === null).length
    : role === 'kepsek' ? ticketActionCount + bookingActionCount + procurementRequests.filter((request) => request.status === 'menunggu_kepsek').length : 0

  return { pendingTicketCount, pendingBookingCount, pendingLoanCount, ticketActionCount, bookingActionCount, reviewCount }
}
