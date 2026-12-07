// Menampilkan pesan dan ikon saat suatu daftar belum memiliki data.
import type { LucideIcon } from 'lucide-react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
}

export function EmptyState({ icon: Icon, title, description }: EmptyStateProps) {
  // Ikon, judul, dan deskripsi memberi konteks saat daftar data masih kosong.
  return <div className="empty-state"><span className="empty-icon"><Icon size={21} /></span><h3>{title}</h3><p>{description}</p></div>
}
