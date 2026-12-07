// Menampilkan satu angka ringkasan pada dashboard beserta keterangannya.
import type { LucideIcon } from 'lucide-react'

interface MetricCardProps {
  label: string
  value: number
  detail: string
  icon: LucideIcon
}

export function MetricCard({ label, value, detail, icon: Icon }: MetricCardProps) {
  // Kartu menyatukan label, angka utama, penjelas, dan ikon untuk satu metrik dashboard.
  return (
    <article className="metric-card">
      <div className="metric-card-top">
        <span>{label}</span>
        <Icon size={18} strokeWidth={1.8} />
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  )
}
