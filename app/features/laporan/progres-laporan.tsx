// Menggambarkan tahap laporan dan menandai titik ketika laporan ditolak.
import { Check, X } from 'lucide-react'
import type { TicketStatus } from '@/app/types/tipe-data-inventaris-dan-alur'

interface ProgresLaporanProps {
  status: TicketStatus
  rejectionStage?: TicketStatus | null
  steps: TicketStatus[]
  labels: Record<TicketStatus, string>
}

export function ProgresLaporan({ status, rejectionStage, steps, labels }: ProgresLaporanProps) {
  // Saat ditolak, indeks tahap asal dipakai untuk membedakan tahap yang selesai dan tahap yang gagal.
  const rejectedIndex = status === 'ditolak'
    ? Math.max(0, steps.indexOf(rejectionStage ?? 'menunggu_kepsek'))
    : -1
  const currentIndex = steps.indexOf(status)

  return (
    // Merender setiap tahapan sebagai selesai, aktif/belum selesai, atau ditolak sesuai status laporan.
    <div className="progress-track" aria-label={`Tahap laporan: ${status === 'ditolak' ? `ditolak saat ${labels[steps[rejectedIndex]]}` : labels[status]}`}>
      {steps.map((step, index) => {
        const rejected = status === 'ditolak' && index >= rejectedIndex
        const complete = status === 'ditolak' ? index < rejectedIndex : index <= currentIndex
        return <div className={`progress-step ${complete ? 'progress-step-done' : ''} ${rejected ? 'progress-step-rejected' : ''}`} key={step}>
          <span className="progress-dot">{rejected && index === rejectedIndex ? <X size={10} /> : complete ? <Check size={10} /> : index + 1}</span>
          <span>{labels[step]}</span>
        </div>
      })}
    </div>
  )
}
