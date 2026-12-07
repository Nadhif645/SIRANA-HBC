// Menampilkan status sesi, pemuatan data, dan persetujuan akun sebelum aplikasi utama dibuka.
import type { AccountApprovalStatus, Role } from '@/app/types/data-akun-pengelola'
import { BrandLogo } from '@/app/brand-logo'

interface TampilanStatusAutentikasiProps {
  authLoading: boolean
  hasAuthUser: boolean
  ready: boolean
  profile: {
    fullName: string
    role: Role
    approvalStatus: AccountApprovalStatus
    isActive: boolean
  } | null
  connectionError: string
  onSignOut: () => void
}

export function TampilanStatusAutentikasi({
  authLoading,
  hasAuthUser,
  ready,
  profile,
  connectionError,
  onSignOut,
}: TampilanStatusAutentikasiProps) {
  // Urutan kondisi menjaga pengguna melihat tahap yang benar sebelum halaman fitur dibuka.
  if (authLoading) return <div className="loading-state">Memeriksa sesi Supabase...</div>
  if (!hasAuthUser) return null
  if (!ready) return <div className="loading-state">Memuat data dari Supabase...</div>
  // Profil kosong setelah data siap menandakan koneksi/profile bermasalah, bukan halaman fitur kosong.
  if (!profile) return (
    <main className="auth-page">
      <section className="auth-panel">
        <h1>Koneksi data bermasalah</h1>
        <p className="auth-message auth-error" role="alert">{connectionError || 'Profil akun tidak ditemukan.'}</p>
        <button className="button button-primary" onClick={onSignOut}>Keluar</button>
      </section>
    </main>
  )
  // Akun pending, ditolak, atau nonaktif tidak diberi akses ke konten utama aplikasi.
  if (profile.approvalStatus !== 'approved' || !profile.isActive) return (
    <main className="auth-page">
      <section className="auth-panel">
        <div className="auth-brand">
          <BrandLogo className="brand-logo auth-brand-logo" />
          <div><strong>SIRANA</strong><span>Habibi Bina Cendikia</span></div>
        </div>
        <h1>{profile.approvalStatus === 'rejected' ? 'Pendaftaran ditolak' : 'Menunggu persetujuan'}</h1>
        <p className="auth-description">
          {profile.approvalStatus === 'rejected'
            ? 'Pendaftaran belum disetujui. Hubungi Admin sekolah untuk informasi lebih lanjut.'
            : `Halo ${profile.fullName}, akun Anda menunggu persetujuan Admin sebelum dapat digunakan.`}
        </p>
        <button className="button button-primary" onClick={onSignOut}>Keluar</button>
      </section>
    </main>
  )

  // Profil aktif dan disetujui tidak memerlukan layar status tambahan.
  return null
}
