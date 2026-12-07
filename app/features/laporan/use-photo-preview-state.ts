// Mengelola foto yang sedang dipratinjau beserta posisi zoom dan gesernya.
import { useRef, useState } from 'react'
import type { DamagePhoto } from '@/app/types/data-laporan-kerusakan'

export function usePhotoPreviewState() {
  // Menyimpan foto aktif, pembesaran, posisi geser, dan data pointer selama drag.
  const [openPhoto, setOpenPhoto] = useState<{ name: string; photos: DamagePhoto[]; index: number } | null>(null)
  const [photoZoom, setPhotoZoom] = useState(1)
  const [photoPan, setPhotoPan] = useState({ x: 0, y: 0 })
  const [photoDragging, setPhotoDragging] = useState(false)
  const photoDragOrigin = useRef<{
    pointerId: number
    pointerX: number
    pointerY: number
    panX: number
    panY: number
  } | null>(null)

  return {
    openPhoto,
    setOpenPhoto,
    photoZoom,
    setPhotoZoom,
    photoPan,
    setPhotoPan,
    photoDragging,
    setPhotoDragging,
    photoDragOrigin,
  }
}
