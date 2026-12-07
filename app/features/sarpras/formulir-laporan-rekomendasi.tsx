// Menyediakan formulir untuk menulis atau mengunggah PDF rekomendasi Sarpras.
import type { ChangeEvent, FormEvent } from 'react'
import { FileText, X } from 'lucide-react'

type RecommendationMode = 'text' | 'upload'

export function FormulirLaporanRekomendasi({
  title,
  reference,
  details,
  mode,
  text,
  file,
  submitting,
  onClose,
  onSubmit,
  onModeChange,
  onTextChange,
  onPdfChange,
}: {
  title: string
  reference: string
  details: string[]
  mode: RecommendationMode
  text: string
  file: File | null
  submitting: boolean
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onModeChange: (mode: RecommendationMode) => void
  onTextChange: (value: string) => void
  onPdfChange: (event: ChangeEvent<HTMLInputElement>) => void
}) {
  // Formulir memilih antara menulis catatan yang dijadikan PDF atau mengunggah PDF rekomendasi.
  return <div className="document-overlay report-overlay" role="presentation" onMouseDown={(event) => {
    if (event.target === event.currentTarget && !submitting) onClose()
  }}>
    <section className="recommendation-dialog" role="dialog" aria-modal="true" aria-labelledby="recommendation-title">
      <header><div><FileText size={18} /><strong id="recommendation-title">Siapkan laporan rekomendasi</strong></div><button className="icon-button" onClick={onClose} disabled={submitting} aria-label="Tutup formulir"><X size={18} /></button></header>
      <form onSubmit={onSubmit}>
        <div className="recommendation-context"><strong>{title} · {reference}</strong>{details.map((detail) => <p key={detail}>{detail}</p>)}</div>
        <fieldset className="recommendation-method">
          <legend>Pilih cara menyiapkan laporan <b>*</b></legend>
          <label className={`recommendation-method-option${mode === 'text' ? ' is-selected' : ''}`}>
            <input type="radio" name="recommendation-method" value="text" checked={mode === 'text'} onChange={() => onModeChange('text')} />
            <span><strong>Tulis rekomendasi</strong><small>Catatan dibuat menjadi PDF.</small></span>
          </label>
          <label className={`recommendation-method-option${mode === 'upload' ? ' is-selected' : ''}`}>
            <input type="radio" name="recommendation-method" value="upload" checked={mode === 'upload'} onChange={() => onModeChange('upload')} />
            <span><strong>Unggah PDF yang sudah dibuat</strong><small>Teruskan dokumen yang sudah tersedia.</small></span>
          </label>
        </fieldset>
        {mode === 'text' ? (
          <label className="field"><span>Hasil pemeriksaan dan rekomendasi Sarpras <b>*</b></span><textarea autoFocus rows={7} value={text} onChange={(event) => onTextChange(event.target.value)} placeholder="Tuliskan kondisi yang ditemukan, tindakan yang disarankan, dan catatan untuk Kepala Sekolah." required /></label>
        ) : (
          <div className="field">
            <span>File PDF rekomendasi <b>*</b></span>
            <label className="upload-control recommendation-upload">
              <FileText size={17} aria-hidden="true" />
              <span>{file?.name ?? 'Pilih file PDF, maksimal 3 MB'}</span>
              <input type="file" accept="application/pdf,.pdf" onChange={onPdfChange} disabled={submitting} />
            </label>
            <small className="recommendation-upload-help">PDF akan disimpan secara privat dan dibaca oleh Kepala Sekolah.</small>
          </div>
        )}
        <p className="form-note"><FileText size={16} />{mode === 'text' ? 'Catatan akan disimpan dan dibuat menjadi PDF privat untuk dibaca Kepala Sekolah.' : 'PDF yang diunggah akan disimpan secara privat untuk dibaca Kepala Sekolah.'}</p>
        <div className="form-footer"><span>{mode === 'text' ? 'Catatan pemeriksaan akan dibuat menjadi PDF.' : 'PDF terpilih akan langsung diteruskan.'}</span><button className="button button-primary" type="submit" disabled={submitting || (mode === 'text' ? !text.trim() : !file)}><FileText size={15} />{submitting ? 'Menyimpan dan meneruskan…' : 'Teruskan kepada Kepala Sekolah'}</button></div>
      </form>
    </section>
  </div>
}
