// Memvalidasi, membaca, dan menghapus foto yang dilampirkan pada laporan kerusakan.
import type { ChangeEvent, Dispatch, SetStateAction } from 'react'
import type { PhotoSelection } from '@/app/types/tipe-data-inventaris-dan-alur'

export function useDamagePhotoActions({
  setPhoto,
  announce,
}: {
  setPhoto: Dispatch<SetStateAction<PhotoSelection[]>>
  announce: (message: string) => void
}) {
  async function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    // Kosongkan input agar pengguna dapat memilih ulang file yang sama setelah validasi gagal.
    const files = Array.from(event.target.files ?? [])
    event.currentTarget.value = ''
    if (files.length === 0) return

    // Batasi format dan ukuran sebelum membaca file ke pratinjau formulir.
    const allowedPhotoTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
    const invalidType = files.find((file) => !allowedPhotoTypes.has(file.type))
    if (invalidType) {
      announce(`${invalidType.name} tidak didukung. Pilih foto JPG, PNG, WebP, atau GIF.`)
      return
    }
    const oversized = files.find((file) => file.size > 3 * 1024 * 1024)
    if (oversized) {
      announce(`${oversized.name} lebih dari 3 MB. Pilih foto yang lebih kecil.`)
      return
    }
    try {
      const selections = await Promise.all(files.map((file) => new Promise<PhotoSelection>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve({ name: file.name, data: String(reader.result), file })
        reader.onerror = () => reject(new Error(`Foto ${file.name} tidak dapat dibaca.`))
        reader.readAsDataURL(file)
      })))
      setPhoto((current) => [...current, ...selections])
    } catch (error) {
      announce(error instanceof Error ? error.message : 'Foto tidak dapat dibaca. Coba pilih ulang.')
    }
  }

  // Hapus foto berdasarkan urutan pilihan tanpa mengubah file lain.
  function removePhoto(index: number) {
    setPhoto((current) => current.filter((_, photoIndex) => photoIndex !== index))
  }

  return { handlePhoto, removePhoto }
}
