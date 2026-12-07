// Menyimpan label peran, pilihan menu, dan aturan visibilitas navigasi.
import { Archive, Building2, CalendarDays, ClipboardCheck, ClipboardList, FilePlus2, FileText, LayoutDashboard, Users } from 'lucide-react'
import type { NavigationItem, SidebarView } from '@/app/components/navigasi-samping'
import type { Role } from '@/app/types/data-akun-pengelola'

export const ROLES: { id: Role; label: string; description: string }[] = [
  { id: 'guru', label: 'Guru / Wali Kelas', description: 'Mengajukan booking dan laporan' },
  { id: 'sarpras', label: 'Wakasek Sarpras', description: 'Memeriksa usulan dan mengelola data ruangan' },
  { id: 'kepsek', label: 'Kepala Sekolah', description: 'Memberi keputusan akhir' },
  { id: 'admin', label: 'Admin', description: 'Mengelola akun dan data ruangan' },
]

type NavigationConfigItem = NavigationItem & { roles: Role[] }

// Daftar pusat navigasi; properti roles membatasi menu yang dirender untuk setiap peran.
export const NAVIGATION: NavigationConfigItem[] = [
  { id: 'dashboard', label: 'Ringkasan', icon: LayoutDashboard, roles: ['guru', 'sarpras', 'kepsek', 'admin'] },
  { id: 'tickets', label: 'Laporan kerusakan', icon: ClipboardList, roles: ['guru', 'sarpras', 'kepsek', 'admin'] },
  { id: 'new-ticket', label: 'Buat laporan', icon: FilePlus2, roles: ['guru'] },
  { id: 'booking', label: 'Booking ruangan', icon: CalendarDays, roles: ['guru', 'sarpras', 'kepsek', 'admin'] },
  { id: 'dataset', label: 'Dataset', icon: Building2, roles: ['guru', 'sarpras', 'kepsek', 'admin'] },
  { id: 'reviews', label: 'Perlu ditinjau', icon: ClipboardCheck, roles: ['sarpras', 'kepsek'] },
  { id: 'loans', label: 'Peminjaman barang', icon: Archive, roles: ['guru', 'sarpras', 'kepsek', 'admin'] },
  { id: 'rooms', label: 'Data ruangan', icon: Building2, roles: ['sarpras', 'admin'] },
  { id: 'accounts', label: 'Kelola akun', icon: Users, roles: ['admin'] },
  { id: 'revision-archives', label: 'Arsip revisi', icon: FileText, roles: ['admin'] },
]

export function roleLabel(role: Role) {
  return ROLES.find((item) => item.id === role)?.label ?? 'Guru / Wali Kelas'
}

export function reviewNavigationLabel(role: Role) {
  return role === 'sarpras'
    ? 'Tinjauan Wakasek Sarpras'
    : role === 'kepsek' ? 'Persetujuan Kepala Sekolah' : 'Perlu ditinjau'
}

// Filter menu berdasarkan peran dan sisipkan label khusus untuk halaman tinjauan.
export function navigationItemsForRole(role: Role, reviewLabel: string): NavigationItem[] {
  return NAVIGATION.filter((item) => item.roles.includes(role)).map((item) =>
    item.id === 'reviews' ? { ...item, label: reviewLabel } : item,
  )
}

export function navigationItemForView(view: SidebarView) {
  return NAVIGATION.find((item) => item.id === view)
}
