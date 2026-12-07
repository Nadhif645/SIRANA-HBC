// Menyediakan aksi berpindah ke foto sebelumnya atau berikutnya pada pratinjau.
import type { Dispatch, SetStateAction } from 'react'
import type { DamagePhoto } from '@/app/types/data-laporan-kerusakan'

interface OpenPhotoPreview {
  name: string
  photos: DamagePhoto[]
  index: number
}

export function usePhotoPreviewNavigationActions({
  setOpenPhoto,
  setPhotoZoom,
}: {
  setOpenPhoto: Dispatch<SetStateAction<OpenPhotoPreview | null>>
  setPhotoZoom: Dispatch<SetStateAction<number>>
}) {
  // Gunakan modulo agar navigasi dari foto pertama kembali ke foto terakhir.
  function showPreviousPhoto() {
    setOpenPhoto((current) => current
      ? { ...current, index: (current.index - 1 + current.photos.length) % current.photos.length }
      : current)
    setPhotoZoom(1)
  }

  // Gunakan modulo agar navigasi dari foto terakhir kembali ke foto pertama.
  function showNextPhoto() {
    setOpenPhoto((current) => current
      ? { ...current, index: (current.index + 1) % current.photos.length }
      : current)
    setPhotoZoom(1)
  }

  return { showPreviousPhoto, showNextPhoto }
}
