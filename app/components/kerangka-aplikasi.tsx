// Menyusun kerangka navigasi, header, area fitur, overlay, dan notifikasi aplikasi.
import type { FormEventHandler, ReactNode } from 'react'
import { GlobalToast } from '@/app/components/global-toast'
import { HeaderAplikasi } from '@/app/components/header-aplikasi'
import { NavigasiSamping, type NavigationItem, type SidebarView } from '@/app/components/navigasi-samping'

export function KerangkaAplikasi({
  children,
  overlays,
  connectionError,
  navItems,
  currentView,
  isMenuOpen,
  reviewCount,
  ticketActionCount,
  bookingActionCount,
  pendingLoanCount,
  pendingAccountCount,
  onNavigate,
  onCloseMenu,
  title,
  roleLabel,
  email,
  onSignOut,
  onOpenMenu,
  notice,
  noticeIsError,
  onInvalid,
  onInput,
  onChange,
}: {
  children: ReactNode
  overlays: ReactNode
  connectionError: string
  navItems: NavigationItem[]
  currentView: SidebarView
  isMenuOpen: boolean
  reviewCount: number
  ticketActionCount: number
  bookingActionCount: number
  pendingLoanCount: number
  pendingAccountCount: number
  onNavigate: (view: SidebarView) => void
  onCloseMenu: () => void
  title: string
  roleLabel: string
  email: string
  onSignOut: () => void
  onOpenMenu: () => void
  notice: string
  noticeIsError: boolean
  onInvalid: FormEventHandler<HTMLDivElement>
  onInput: FormEventHandler<HTMLDivElement>
  onChange: FormEventHandler<HTMLDivElement>
}) {
  // Validasi form diteruskan pada pembungkus agar pesan isian dapat dilokalkan di seluruh halaman.
  return <div className="app-shell" onInvalidCapture={onInvalid} onInputCapture={onInput} onChangeCapture={onChange}>
    {/* Navigasi menerima view aktif dan hitungan antrean agar menu serta badge tetap sinkron. */}
    <NavigasiSamping
      navItems={navItems}
      currentView={currentView}
      isOpen={isMenuOpen}
      reviewCount={reviewCount}
      ticketActionCount={ticketActionCount}
      bookingActionCount={bookingActionCount}
      pendingLoanCount={pendingLoanCount}
      pendingAccountCount={pendingAccountCount}
      onNavigate={onNavigate}
      onClose={onCloseMenu}
    />
    {/* Area utama menampilkan identitas halaman, error koneksi, lalu konten fitur yang dipilih. */}
    <main className="main-area">
      <HeaderAplikasi title={title} roleLabel={roleLabel} email={email} onSignOut={onSignOut} onOpenMenu={onOpenMenu} />
      <div className="content-wrap">
        {connectionError && <p className="auth-message auth-error" role="alert">{connectionError}</p>}
        {children}
      </div>
    </main>
    {/* Overlay dan toast diletakkan di luar konten utama agar dapat menutup seluruh halaman. */}
    {overlays}
    <GlobalToast notice={notice} isError={noticeIsError} />
  </div>
}
