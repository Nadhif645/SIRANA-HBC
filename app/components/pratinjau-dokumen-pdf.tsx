// Menampilkan dokumen PDF privat dalam dialog pratinjau.
import { FileText, X } from 'lucide-react'

export function PratinjauDokumenPdf({
  name,
  url,
  onClose,
}: {
  name: string
  url: string
  onClose: () => void
}) {
  // Klik pada latar menutup dialog, sedangkan klik di dalam panel tidak menutupnya.
  return <div className="document-overlay" role="presentation" onMouseDown={(event) => {
    if (event.target === event.currentTarget) onClose()
  }}>
    <section className="document-dialog" role="dialog" aria-modal="true" aria-label={`Pratinjau PDF: ${name}`}>
      <header><div><FileText size={18} /><strong>{name}</strong></div><button className="icon-button" onClick={onClose} aria-label="Tutup pratinjau PDF"><X size={18} /></button></header>
      {/* URL berasal dari proses pembacaan file privat sebelum diteruskan ke komponen ini. */}
      <iframe src={url} title={`Pratinjau PDF ${name}`} />
    </section>
  </div>
}
