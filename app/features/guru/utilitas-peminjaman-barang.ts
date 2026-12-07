// Menghitung keterlambatan dan menampilkan label status peminjaman barang.
import type { ItemLoan, LoanStatus } from '@/app/types/data-peminjaman-barang'

// Hitung hari kalender terlambat; bila bukti sudah dikirim, hitungan berhenti pada waktu pengiriman.
export function loanLateDays(expectedReturnDate: string, returnStoppedAt: string | null, status: LoanStatus, now: number) {
  if (!returnStoppedAt && !['dipinjam', 'menunggu_verifikasi_kembali'].includes(status)) return 0
  const dueDate = new Date(`${expectedReturnDate}T00:00:00`)
  const comparisonDate = returnStoppedAt ? new Date(returnStoppedAt) : new Date(now)
  if (!Number.isFinite(dueDate.getTime()) || !Number.isFinite(comparisonDate.getTime())) return 0
  const dueDay = Date.UTC(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate())
  const comparisonDay = Date.UTC(comparisonDate.getFullYear(), comparisonDate.getMonth(), comparisonDate.getDate())
  return Math.max(0, Math.floor((comparisonDay - dueDay) / 86_400_000))
}

// Tampilkan ketepatan waktu hanya setelah barang mulai dipinjam atau proses kembali dimulai.
export function loanTimelinessLabel(loan: ItemLoan, now: number) {
  const hasStarted = ['dipinjam', 'menunggu_verifikasi_kembali', 'dikembalikan'].includes(loan.status)
  if (!hasStarted) return 'Tidak berlaku'

  const returnStoppedAt = loan.returnSubmittedAt ?? (loan.status === 'dikembalikan' ? loan.returnedAt : null)
  const lateDays = loanLateDays(loan.expectedReturnDate, returnStoppedAt, loan.status, now)
  if (returnStoppedAt) return lateDays > 0 ? `Terlambat ${lateDays} hari` : 'Tepat waktu'
  return lateDays > 0 ? `Terlambat ${lateDays} hari, belum dikembalikan` : 'Belum dikembalikan'
}

// Terjemahkan kode status database menjadi label yang dibaca pengguna.
export function loanStatusLabel(status: LoanStatus) {
  return ({
    diajukan: 'Diajukan',
    verifikasi_sarpras: 'Verifikasi Sarpras',
    menunggu_kepsek: 'Menunggu Kepala Sekolah',
    disetujui: 'Disetujui',
    ditolak: 'Ditolak',
    dipinjam: 'Dipinjam',
    menunggu_verifikasi_kembali: 'Menunggu verifikasi pengembalian',
    dikembalikan: 'Dikembalikan',
  } as Record<LoanStatus, string>)[status]
}
