// Menggabungkan dialog pratinjau foto/PDF, revisi pengajuan, dan rekomendasi.
import type { ChangeEvent, FormEvent, PointerEvent as ReactPointerEvent } from 'react'
import { PratinjauDokumenPdf } from '@/app/components/pratinjau-dokumen-pdf'
import { PratinjauFotoKerusakan } from '@/app/features/laporan/pratinjau-foto-kerusakan'
import { EditorRevisiPengajuan } from '@/app/features/shared/editor-revisi-pengajuan'
import { FormulirLaporanRekomendasi } from '@/app/features/sarpras/formulir-laporan-rekomendasi'
import type { DamagePhoto } from '@/app/types/data-laporan-kerusakan'
import type { InventoryItem, Room } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { RevisionFiles, RevisionTarget, RevisionValues } from '@/app/types/data-revisi-pengajuan'
import type { RecommendationDraft } from '@/app/features/sarpras/use-recommendation-actions'

type OpenDocument = { name: string; url: string } | null
type OpenPhoto = { name: string; photos: DamagePhoto[]; index: number } | null

export function PanelOverlayHalaman({
  openDocument,
  onCloseDocument,
  openPhoto,
  photoZoom,
  photoPan,
  photoDragging,
  onClosePhoto,
  onPhotoZoomChange,
  onPreviousPhoto,
  onNextPhoto,
  onPhotoPointerDown,
  onPhotoPointerMove,
  onPhotoPointerEnd,
  revisionTarget,
  rooms,
  inventoryItems,
  today,
  onCloseRevision,
  onSaveRevision,
  recommendationDraft,
  recommendationMode,
  recommendationText,
  recommendationPdf,
  recommendationSubmitting,
  onCloseRecommendation,
  onSubmitRecommendation,
  onRecommendationModeChange,
  onRecommendationTextChange,
  onRecommendationPdfChange,
}: {
  openDocument: OpenDocument
  onCloseDocument: () => void
  openPhoto: OpenPhoto
  photoZoom: number
  photoPan: { x: number; y: number }
  photoDragging: boolean
  onClosePhoto: () => void
  onPhotoZoomChange: (zoom: number) => void
  onPreviousPhoto: () => void
  onNextPhoto: () => void
  onPhotoPointerDown: (event: ReactPointerEvent<HTMLImageElement>) => void
  onPhotoPointerMove: (event: ReactPointerEvent<HTMLImageElement>) => void
  onPhotoPointerEnd: (event: ReactPointerEvent<HTMLImageElement>) => void
  revisionTarget: RevisionTarget | null
  rooms: Room[]
  inventoryItems: InventoryItem[]
  today: string
  onCloseRevision: () => void
  onSaveRevision: (values: RevisionValues, files: RevisionFiles) => Promise<boolean>
  recommendationDraft: RecommendationDraft | null
  recommendationMode: 'text' | 'upload'
  recommendationText: string
  recommendationPdf: File | null
  recommendationSubmitting: boolean
  onCloseRecommendation: () => void
  onSubmitRecommendation: (event: FormEvent<HTMLFormElement>) => void
  onRecommendationModeChange: (mode: 'text' | 'upload') => void
  onRecommendationTextChange: (value: string) => void
  onRecommendationPdfChange: (event: ChangeEvent<HTMLInputElement>) => void
}) {
  // Setiap dialog dirender hanya ketika state terkait berisi target yang sedang dibuka.
  return <>
    {/* Pratinjau dokumen menerima URL hasil pembacaan file dan aksi untuk menutupnya. */}
    {openDocument && <PratinjauDokumenPdf name={openDocument.name} url={openDocument.url} onClose={onCloseDocument} />}
    {/* Pratinjau foto menerima navigasi, zoom, dan pointer-pan dari halaman induk. */}
    {openPhoto && <PratinjauFotoKerusakan photo={openPhoto} zoom={photoZoom} pan={photoPan} dragging={photoDragging} onClose={onClosePhoto} onZoomChange={onPhotoZoomChange}
      onPrevious={onPreviousPhoto}
      onNext={onNextPhoto}
      onPointerDown={onPhotoPointerDown} onPointerMove={onPhotoPointerMove} onPointerEnd={onPhotoPointerEnd} />}
    {/* Editor revisi menerima snapshot pengajuan dan callback simpan dari halaman induk. */}
    {revisionTarget && <EditorRevisiPengajuan key={`${revisionTarget.kind}-${revisionTarget.record.id}`} target={revisionTarget} rooms={rooms} items={inventoryItems} today={today} onClose={onCloseRevision} onSave={onSaveRevision} />}
    {/* Formulir rekomendasi muncul hanya setelah reviewer menyiapkan draf pemeriksaan. */}
    {recommendationDraft && <FormulirLaporanRekomendasi title={recommendationDraft.title} reference={recommendationDraft.reference} details={recommendationDraft.details}
      mode={recommendationMode} text={recommendationText} file={recommendationPdf} submitting={recommendationSubmitting} onClose={onCloseRecommendation}
      onSubmit={onSubmitRecommendation} onModeChange={onRecommendationModeChange} onTextChange={onRecommendationTextChange} onPdfChange={onRecommendationPdfChange} />}
  </>
}
