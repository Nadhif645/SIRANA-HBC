// Memformat kelas status dan menyusun pesan error yang aman untuk ditampilkan.
// Petakan status alur ke kelas warna UI yang konsisten.
export function statusClass(status: string) {
  if (['selesai', 'disetujui', 'proses_perbaikan'].includes(status)) return 'status status-green'
  if (status === 'ditolak') return 'status status-danger'
  if (status === 'dibatalkan') return 'status status-muted'
  if (['menunggu_kepsek', 'verifikasi_lapangan'].includes(status)) return 'status status-gold'
  return 'status status-teal'
}

// Ambil pesan dari respons Edge Function bila JSON tersedia, lalu gunakan pesan fallback.
export async function edgeFunctionErrorMessage(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'context' in error && error.context instanceof Response) {
    try {
      const body = await error.context.clone().json() as { message?: unknown }
      if (typeof body.message === 'string' && body.message.trim()) return `${fallback} ${body.message}`
    } catch {
      // Use the function client's message when the response is not JSON.
    }
  }
  const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message
    : ''
  return message ? `${fallback} Detail: ${message}` : fallback
}

// Ubah kode error PostgreSQL umum menjadi pesan yang dapat dipahami pengguna.
export function formatActionError(error: { code?: string; message?: string }, fallback: string) {
  if (error.message?.includes('Jumlah rusak aktif pada dataset tidak konsisten')) return 'Laporan sedang di proses tidak bisa dihapus.'
  if (error.code === '23505') return 'Data dengan nilai tersebut sudah digunakan. Gunakan nilai lain.'
  if (error.code === '23503') return 'Data masih digunakan oleh catatan lain dan tidak dapat dihapus.'
  if (error.code === '42501') return 'Akun ini tidak memiliki izin untuk melakukan tindakan tersebut.'
  if (['P0001', '23514'].includes(error.code ?? '') && error.message && !/duplicate key|constraint|violates|permission denied|foreign key|row-level security/i.test(error.message)) {
    return error.message
  }
  return fallback
}
