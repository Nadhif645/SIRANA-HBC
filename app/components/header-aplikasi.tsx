// Menampilkan judul halaman, identitas pengguna, peran, serta kontrol menu dan keluar.
import { Menu, ShieldCheck } from 'lucide-react'

export function HeaderAplikasi({
  title,
  roleLabel,
  email,
  onSignOut,
  onOpenMenu,
}: {
  title: string
  roleLabel: string
  email: string
  onSignOut: () => void
  onOpenMenu: () => void
}) {
  return <header className="topbar">
    {/* Judul menjelaskan halaman yang sedang aktif dan tombol menu membuka navigasi mobile. */}
    <div className="topbar-left">
      <button className="mobile-menu icon-button" onClick={onOpenMenu} aria-label="Buka menu">
        <Menu size={20} />
      </button>
      <div>
        <div className="eyebrow">LAYANAN SARANA DAN PRASARANA</div>
        <h1>{title}</h1>
      </div>
    </div>
    {/* Informasi peran dan email memberi konteks akun; tombol Keluar menjalankan sign-out. */}
    <div className="topbar-actions">
      <span className="role-chip"><ShieldCheck size={15} />{roleLabel}</span>
      <span className="signed-in-email">{email}</span>
      <button className="button button-quiet signout-button" onClick={onSignOut}>Keluar</button>
    </div>
  </header>
}
