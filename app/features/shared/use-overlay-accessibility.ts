// Mengatur fokus keyboard, navigasi, dan pembersihan URL pada pratinjau dialog.
import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import type { DamagePhoto } from '@/app/types/data-laporan-kerusakan'
import type { RecommendationDraft } from '@/app/features/sarpras/use-recommendation-actions'

type OpenDocument = { name: string; url: string } | null
type OpenPhoto = { name: string; photos: DamagePhoto[]; index: number } | null
type PhotoDragOrigin = { pointerId: number; pointerX: number; pointerY: number; panX: number; panY: number }
type PreviousFocus = MutableRefObject<HTMLElement | null>

export function useOverlayAccessibility({
  openDocument,
  setOpenDocument,
  openPhoto,
  setOpenPhoto,
  photoZoom,
  setPhotoZoom,
  setPhotoPan,
  setPhotoDragging,
  photoDragOrigin,
  recommendationDraft,
  recommendationSubmitting,
  setRecommendationDraft,
  previousFocus,
}: {
  openDocument: OpenDocument
  setOpenDocument: Dispatch<SetStateAction<OpenDocument>>
  openPhoto: OpenPhoto
  setOpenPhoto: Dispatch<SetStateAction<OpenPhoto>>
  photoZoom: number
  setPhotoZoom: Dispatch<SetStateAction<number>>
  setPhotoPan: Dispatch<SetStateAction<{ x: number; y: number }>>
  setPhotoDragging: Dispatch<SetStateAction<boolean>>
  photoDragOrigin: MutableRefObject<PhotoDragOrigin | null>
  recommendationDraft: RecommendationDraft | null
  recommendationSubmitting: boolean
  setRecommendationDraft: Dispatch<SetStateAction<RecommendationDraft | null>>
  previousFocus: PreviousFocus
}) {
  // Perangkap fokus dokumen dalam dialog, dukung Escape, lalu pulihkan fokus pemanggil.
  useEffect(() => {
    if (!openDocument) return
    const dialog = document.querySelector('.document-dialog')
    const focusable = Array.from(dialog?.querySelectorAll<HTMLElement>('button, iframe, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])
    focusable[0]?.focus()

    function keepFocusInDialog(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpenDocument(null)
        return
      }
      if (event.key !== 'Tab' || focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', keepFocusInDialog)
    return () => {
      window.removeEventListener('keydown', keepFocusInDialog)
      previousFocus.current?.focus()
      previousFocus.current = null
    }
  }, [openDocument])

  // Reset posisi geser ketika foto atau indeks foto berubah.
  useEffect(() => {
    setPhotoPan({ x: 0, y: 0 })
    setPhotoDragging(false)
    photoDragOrigin.current = null
  }, [openPhoto?.name, openPhoto?.index])

  useEffect(() => {
    if (photoZoom === 1) {
      setPhotoPan({ x: 0, y: 0 })
      setPhotoDragging(false)
      photoDragOrigin.current = null
    }
  }, [photoZoom])

  // Dialog foto mendukung Escape, panah kiri/kanan, dan siklus fokus keyboard.
  useEffect(() => {
    if (!openPhoto) return
    const closeButton = document.querySelector<HTMLElement>('.photo-dialog-close')
    const photoCount = openPhoto.photos.length
    closeButton?.focus()
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpenPhoto(null)
      if (event.key === 'ArrowLeft' && photoCount > 1) {
        setOpenPhoto((current) => current ? { ...current, index: (current.index - 1 + current.photos.length) % current.photos.length } : current)
        setPhotoZoom(1)
      }
      if (event.key === 'ArrowRight' && photoCount > 1) {
        setOpenPhoto((current) => current ? { ...current, index: (current.index + 1) % current.photos.length } : current)
        setPhotoZoom(1)
      }
      if (event.key === 'Tab') {
        const dialog = document.querySelector('.photo-dialog')
        const focusable = Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      previousFocus.current?.focus()
      previousFocus.current = null
    }
  }, [openPhoto?.name, openPhoto?.photos.length])

  useEffect(() => {
    if (!recommendationDraft) return
    const dialog = document.querySelector('.recommendation-dialog')
    const getFocusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled)') ?? [])
    getFocusable()[0]?.focus()
    function keepReportFocus(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (!recommendationSubmitting) setRecommendationDraft(null)
        return
      }
      if (event.key !== 'Tab') return
      const focusable = getFocusable()
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', keepReportFocus)
    return () => {
      window.removeEventListener('keydown', keepReportFocus)
      previousFocus.current?.focus()
      previousFocus.current = null
    }
  }, [recommendationDraft, recommendationSubmitting])

  useEffect(() => () => {
    if (openDocument) URL.revokeObjectURL(openDocument.url)
  }, [openDocument])
}
