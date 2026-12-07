// Menampilkan bukti foto kerusakan dengan navigasi, pembesaran, dan penggeseran.
import Image from 'next/image'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { ChevronLeft, ChevronRight, ImagePlus, X, ZoomIn, ZoomOut } from 'lucide-react'
import type { DamagePhoto } from '@/app/types/data-laporan-kerusakan'

export function PratinjauFotoKerusakan({
  photo,
  zoom,
  pan,
  dragging,
  onClose,
  onZoomChange,
  onPrevious,
  onNext,
  onPointerDown,
  onPointerMove,
  onPointerEnd,
}: {
  photo: { name: string; photos: DamagePhoto[]; index: number }
  zoom: number
  pan: { x: number; y: number }
  dragging: boolean
  onClose: () => void
  onZoomChange: (zoom: number) => void
  onPrevious: () => void
  onNext: () => void
  onPointerDown: (event: ReactPointerEvent<HTMLImageElement>) => void
  onPointerMove: (event: ReactPointerEvent<HTMLImageElement>) => void
  onPointerEnd: (event: ReactPointerEvent<HTMLImageElement>) => void
}) {
  // Dialog ini menyediakan kontrol zoom, navigasi foto, dan penggeseran gambar yang sedang diperbesar.
  return <div className="document-overlay photo-overlay" role="presentation" onMouseDown={(event) => {
    if (event.target === event.currentTarget) onClose()
  }}>
    <section className="photo-dialog" role="dialog" aria-modal="true" aria-label={`Foto kerusakan: ${photo.name}`}>
      <header>
        <div><ImagePlus size={18} /><strong>{photo.name} · {photo.photos[photo.index]?.name}</strong><span className="photo-counter">{photo.index + 1} / {photo.photos.length}</span></div>
        <div className="photo-dialog-tools">
          <button className="button button-quiet" onClick={() => onZoomChange(Math.max(1, Number((zoom - 0.25).toFixed(2))))} disabled={zoom <= 1} aria-label="Perkecil foto"><ZoomOut size={15} /></button>
          <span className="photo-zoom-value">{Math.round(zoom * 100)}%</span>
          {zoom > 1 && <span className="photo-pan-hint">Tarik foto untuk menggeser</span>}
          <button className="button button-quiet" onClick={() => onZoomChange(Math.min(4, Number((zoom + 0.25).toFixed(2))))} disabled={zoom >= 4} aria-label="Perbesar foto"><ZoomIn size={15} /></button>
          <button className="button button-quiet photo-dialog-close" onClick={onClose} aria-label="Tutup foto"><X size={18} /></button>
        </div>
      </header>
      <div className="photo-dialog-image">
        <button className="photo-nav-button" onClick={onPrevious} disabled={photo.photos.length < 2} aria-label="Foto sebelumnya"><ChevronLeft size={22} /></button>
        <Image key={photo.photos[photo.index]?.path} src={photo.photos[photo.index]?.url ?? ''} alt={`Foto ${photo.index + 1} kerusakan ${photo.name}`} width={1600} height={1200} unoptimized
          className={dragging ? 'photo-dragging' : undefined}
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, cursor: zoom > 1 ? dragging ? 'grabbing' : 'grab' : 'default', touchAction: zoom > 1 ? 'none' : 'auto' }}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onDragStart={(event) => event.preventDefault()} />
        <button className="photo-nav-button" onClick={onNext} disabled={photo.photos.length < 2} aria-label="Foto berikutnya"><ChevronRight size={22} /></button>
      </div>
    </section>
  </div>
}
