// Menyimpan foto yang dipilih pengguna untuk dilampirkan pada laporan kerusakan.
import { useState } from 'react'
import type { PhotoSelection } from '@/app/types/tipe-data-inventaris-dan-alur'

export function useDamagePhotoSelectionState() {
  // Menyimpan file foto beserta metadata pilihan hingga formulir laporan dikirim.
  const [photo, setPhoto] = useState<PhotoSelection[]>([])
  return { photo, setPhoto }
}
