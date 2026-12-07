// Mengatur pemindahan foto saat gambar diperbesar di pratinjau.
import type { MutableRefObject, PointerEvent as ReactPointerEvent } from 'react'

type PhotoDragOrigin = {
  pointerId: number
  pointerX: number
  pointerY: number
  panX: number
  panY: number
}

type PhotoPan = { x: number; y: number }

export function usePhotoPanActions({
  photoZoom,
  photoPan,
  photoDragOrigin,
  setPhotoPan,
  setPhotoDragging,
}: {
  photoZoom: number
  photoPan: PhotoPan
  photoDragOrigin: MutableRefObject<PhotoDragOrigin | null>
  setPhotoPan: (pan: PhotoPan) => void
  setPhotoDragging: (dragging: boolean) => void
}) {
  // Geser hanya diizinkan setelah zoom; pointer capture menjaga gerakan tetap terlacak di luar gambar.
  function startPhotoPan(event: ReactPointerEvent<HTMLImageElement>) {
    if (photoZoom <= 1 || event.button !== 0) return
    event.preventDefault()
    photoDragOrigin.current = {
      pointerId: event.pointerId,
      pointerX: event.clientX,
      pointerY: event.clientY,
      panX: photoPan.x,
      panY: photoPan.y,
    }
    setPhotoDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  // Hitung posisi baru dari titik awal drag supaya pergeseran tidak terakumulasi secara keliru.
  function movePhotoPan(event: ReactPointerEvent<HTMLImageElement>) {
    const origin = photoDragOrigin.current
    if (!origin || origin.pointerId !== event.pointerId) return
    setPhotoPan({
      x: origin.panX + event.clientX - origin.pointerX,
      y: origin.panY + event.clientY - origin.pointerY,
    })
  }

  function finishPhotoPan(event: ReactPointerEvent<HTMLImageElement>) {
    if (photoDragOrigin.current?.pointerId !== event.pointerId) return
    photoDragOrigin.current = null
    setPhotoDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  return { startPhotoPan, movePhotoPan, finishPhotoPan }
}
