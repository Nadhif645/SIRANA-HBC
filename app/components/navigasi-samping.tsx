// Menampilkan navigasi utama, jumlah tindak lanjut, dan menu samping versi mobile.
import { CircleHelp, X, type LucideIcon } from 'lucide-react'
import { BrandLogo } from '@/app/brand-logo'

export type SidebarView = 'dashboard' | 'tickets' | 'new-ticket' | 'booking' | 'dataset' | 'reviews' | 'loans' | 'rooms' | 'accounts' | 'revision-archives'

export type NavigationItem = {
  id: SidebarView
  label: string
  icon: LucideIcon
}

export function NavigasiSamping({
  navItems,
  currentView,
  isOpen,
  reviewCount,
  ticketActionCount,
  bookingActionCount,
  pendingLoanCount,
  pendingAccountCount,
  onNavigate,
  onClose,
}: {
  navItems: NavigationItem[]
  currentView: SidebarView
  isOpen: boolean
  reviewCount: number
  ticketActionCount: number
  bookingActionCount: number
  pendingLoanCount: number
  pendingAccountCount: number
  onNavigate: (view: SidebarView) => void
  onClose: () => void
}) {
  // View aktif diberi penanda, sementara tombol navigasi meneruskan pilihan ke halaman induk.
  return <>
    <aside className={`sidebar ${isOpen ? 'sidebar-open' : ''}`}>
      {/* Identitas yayasan dan tombol tutup berada di bagian kepala sidebar. */}
      <div className="brand">
        <BrandLogo className="brand-logo sidebar-brand-logo" />
        <div className="brand-copy">
          <span className="brand-name">SIRANA</span>
          <span className="brand-school">Habibi Bina Cendikia</span>
        </div>
        <button className="mobile-close icon-button" onClick={onClose} aria-label="Tutup menu">
          <X size={19} />
        </button>
      </div>

      <div className="sidebar-label">MENU UTAMA</div>
      {/* Daftar menu dibentuk dari konfigurasi peran yang sudah difilter oleh halaman induk. */}
      <nav className="nav-list" aria-label="Navigasi utama">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button key={id} className={`nav-item ${currentView === id ? 'nav-item-active' : ''}`} onClick={() => onNavigate(id)}>
            <Icon size={18} strokeWidth={1.8} />
            <span>{label}</span>
            {/* Badge hanya tampil pada menu yang memiliki antrean tindakan. */}
            {id === 'reviews' && reviewCount > 0 && <span className="nav-count">{reviewCount}</span>}
            {id === 'tickets' && ticketActionCount > 0 && <span className="nav-count" aria-label={`${ticketActionCount} laporan perlu ditindaklanjuti`}>{ticketActionCount}</span>}
            {id === 'booking' && bookingActionCount > 0 && <span className="nav-count" aria-label={`${bookingActionCount} booking perlu ditindaklanjuti`}>{bookingActionCount}</span>}
            {id === 'loans' && pendingLoanCount > 0 && <span className="nav-count" aria-label={`${pendingLoanCount} peminjaman menunggu tindakan`}>{pendingLoanCount}</span>}
            {id === 'accounts' && pendingAccountCount > 0 && <span className="nav-count" aria-label={`${pendingAccountCount} pendaftaran akun menunggu persetujuan`}>{pendingAccountCount}</span>}
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="help-box">
          <CircleHelp size={17} />
          <div>
            <strong>Butuh bantuan?</strong>
            <span>Hubungi Wakasek Sarpras.</span>
          </div>
        </div>
        <div className="prototype-note">Data tersambung ke Supabase</div>
      </div>
    </aside>

    {/* Lapisan gelap menutup sidebar mobile saat area di luar menu ditekan. */}
    {isOpen && <button className="mobile-scrim" onClick={onClose} aria-label="Tutup navigasi" />}
  </>
}
