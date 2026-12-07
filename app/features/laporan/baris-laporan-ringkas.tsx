// Menampilkan ringkasan satu laporan pada panel daftar terbaru.
import { TicketCheck } from 'lucide-react'

interface BarisLaporanRingkasProps {
  title: string
  equipment: string
  damagedQuantity: number | null

  statusLabel: string
  statusClassName: string
  dateLabel: string
}

export function BarisLaporanRingkas({
  title,
  equipment,
  damagedQuantity,
  statusLabel,
  statusClassName,
  dateLabel,
}: BarisLaporanRingkasProps) {
  // Menyatukan judul, ringkasan barang dan jumlah rusak, tanggal, serta status dalam satu baris daftar.
  return <div className="compact-row"><span className="compact-icon"><TicketCheck size={16} /></span><div className="compact-copy"><strong>{title}</strong><small>{equipment} · Rusak {damagedQuantity ?? '–'} · {dateLabel}</small></div><span className={statusClassName}>{statusLabel}</span></div>
}
